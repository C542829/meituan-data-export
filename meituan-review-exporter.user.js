// ==UserScript==
// @name         美团/大众点评商家后台评价导出工具
// @namespace    https://github.com/C542829/meituan-data-export
// @version      1.0.5
// @description  自动捕获美团/大众点评后台常规评价与折叠评价接口参数，支持批量分页抓取并导出完整 JSON 数据，支持面板最小化与位置状态本地记忆
// @author       C542829
// @homepageURL  https://github.com/C542829/meituan-data-export
// @supportURL   https://github.com/C542829/meituan-data-export/issues
// @updateURL    https://raw.githubusercontent.com/C542829/meituan-data-export/main/meituan-review-exporter.user.js
// @downloadURL  https://raw.githubusercontent.com/C542829/meituan-data-export/main/meituan-review-exporter.user.js
// @match        *://e.dianping.com/*
// @match        *://*.meituan.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

;(function () {
  'use strict'

  // 仅在承载具体评价业务的子 iframe 中运行，避免外层壳重复渲染面板
  if (window.top === window.self && location.pathname.includes('/app/merchant-platform/')) {
    return
  }

  // 本地存储 Key
  const STORAGE_KEY_MINIMIZED = 'mt_exporter_is_minimized'
  const STORAGE_KEY_PANEL_POS = 'mt_exporter_panel_pos'
  const STORAGE_KEY_BADGE_POS = 'mt_exporter_badge_pos'

  // 存储捕获到的最新请求上下文
  const capturedContext = {
    ready: false,
    type: 'normal', // 'normal' | 'folded'
    url: '',
    method: 'POST',
    headers: {},
    body: null,
    isJsonBody: true,
    updateTime: null,
  }

  let isExporting = false

  // ----------------------------------------------------
  // 1. 双通道请求拦截 (常规评价 + 折叠评价)
  // ----------------------------------------------------
  function detectReviewApiType(url) {
    if (!url) return null
    if (url.includes('/pcbottomshopreview/listV2') || url.includes('/pcbottomshopreview/')) {
      return 'folded'
    }
    if (url.includes('/gateway/merchant/review/list') || url.includes('/merchant/review/list')) {
      return 'normal'
    }
    return null
  }

  function recordContext(type, url, method, headers, body) {
    capturedContext.type = type
    capturedContext.url = url
    capturedContext.method = (method || (type === 'folded' ? 'GET' : 'POST')).toUpperCase()
    capturedContext.headers = Object.assign({}, headers)
    capturedContext.updateTime = new Date()
    capturedContext.ready = true

    if (typeof body === 'string') {
      try {
        capturedContext.body = JSON.parse(body)
        capturedContext.isJsonBody = true
      } catch (e) {
        capturedContext.body = body
        capturedContext.isJsonBody = false
      }
    } else {
      capturedContext.body = body
      capturedContext.isJsonBody = typeof body === 'object' && body !== null
    }

    const modeLabel = type === 'folded' ? '折叠评论' : '常规评价'
    updateUIStatus(true, modeLabel)
    addLog(`已同步【${modeLabel}】接口参数 (${capturedContext.method})`)
  }

  // 劫持 Fetch
  const originalFetch = window.fetch
  window.fetch = async function (...args) {
    let [resource, config] = args
    let url = typeof resource === 'string' ? resource : resource && resource.url ? resource.url : ''
    let method = (config && config.method) || (resource && resource.method) || 'GET'
    let headers = (config && config.headers) || (resource && resource.headers) || {}
    let body = config && config.body !== undefined ? config.body : null

    const apiType = detectReviewApiType(url)
    if (apiType) {
      let plainHeaders = {}
      if (headers instanceof Headers) {
        headers.forEach((v, k) => {
          plainHeaders[k] = v
        })
      } else if (typeof headers === 'object') {
        plainHeaders = Object.assign({}, headers)
      }
      recordContext(apiType, url, method, plainHeaders, body)
    }
    return originalFetch.apply(this, args)
  }

  // 劫持 XHR
  const originalOpen = XMLHttpRequest.prototype.open
  const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader
  const originalSend = XMLHttpRequest.prototype.send

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._reqUrl = url
    this._reqMethod = method
    this._reqHeaders = {}
    return originalOpen.apply(this, [method, url, ...rest])
  }

  XMLHttpRequest.prototype.setRequestHeader = function (header, value) {
    if (!this._reqHeaders) this._reqHeaders = {}
    this._reqHeaders[header] = value
    return originalSetRequestHeader.apply(this, [header, value])
  }

  XMLHttpRequest.prototype.send = function (body) {
    const apiType = detectReviewApiType(this._reqUrl)
    if (apiType) {
      recordContext(apiType, this._reqUrl, this._reqMethod, this._reqHeaders, body)
    }
    return originalSend.apply(this, [body])
  }

  // ----------------------------------------------------
  // 2. 导出与翻页核心逻辑 (兼容常规 POST 与折叠 GET)
  // ----------------------------------------------------
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

  function extractReviewList(resJson) {
    if (!resJson) return []
    const data = resJson.data !== undefined ? resJson.data : resJson

    if (Array.isArray(data)) return data
    if (data && typeof data === 'object') {
      const candidateKeys = [
        'reviewDetails',
        'list',
        'reviewList',
        'records',
        'items',
        'bottomReviewList',
        'foldReviewList',
        'comments',
        'reviews',
      ]
      for (const key of candidateKeys) {
        if (Array.isArray(data[key])) return data[key]
      }
      if (data.page && Array.isArray(data.page.records)) return data.page.records
      if (data.page && Array.isArray(data.page.list)) return data.page.list
    }
    return []
  }

  function extractTotalInfo(resJson, pageSize) {
    const data = resJson && resJson.data && typeof resJson.data === 'object' ? resJson.data : resJson
    if (!data || typeof data !== 'object') return { totalCount: null, totalPages: null }

    let totalCount = null
    const countKeys = ['totalSize', 'totalCount', 'total', 'recordCount', 'count']
    for (const key of countKeys) {
      if (typeof data[key] === 'number') {
        totalCount = data[key]
        break
      }
    }

    let totalPages = null
    const pageKeys = ['totalPage', 'totalPages', 'pageCount']
    for (const key of pageKeys) {
      if (typeof data[key] === 'number') {
        totalPages = data[key]
        break
      }
    }

    if (totalPages === null && totalCount !== null && pageSize > 0) {
      totalPages = Math.ceil(totalCount / pageSize)
    }

    return { totalCount, totalPages }
  }

  async function startScraping() {
    if (!capturedContext.ready) {
      addLog('未捕获到评价请求，请在页面上切换一次分页或点击查询！', 'error')
      return
    }

    if (isExporting) {
      addLog('抓取任务正在进行中，请勿重复点击', 'warn')
      return
    }

    const maxPagesInput = parseInt(document.getElementById('mt-export-max-pages').value, 10) || 100
    const pageSize = parseInt(document.getElementById('mt-export-page-size').value, 10) || 20
    const isFolded = capturedContext.type === 'folded'
    const modeLabel = isFolded ? '折叠评论' : '常规评价'

    isExporting = true
    setExportBtnState(true)
    addLog(`开始抓取【${modeLabel}】...`)

    const allReviews = []
    let currentPage = 1
    let totalPages = maxPagesInput

    try {
      while (currentPage <= totalPages) {
        addLog(`正在抓取第 ${currentPage}/${totalPages} 页...`)

        let reqUrl = capturedContext.url
        let reqBody = null

        if (capturedContext.method === 'GET') {
          // 折叠评论接口为 GET，通过 URL Query 参数动态控制 pageNo / pageSize
          const parsedUrl = new URL(reqUrl, window.location.origin)
          parsedUrl.searchParams.set('pageNo', String(currentPage))
          parsedUrl.searchParams.set('pageSize', String(pageSize))
          reqUrl = parsedUrl.toString()
        } else if (capturedContext.isJsonBody) {
          // 常规评价接口为 POST JSON
          const payload = JSON.parse(JSON.stringify(capturedContext.body || {}))
          payload.pageNo = currentPage
          payload.pageSize = pageSize
          reqBody = JSON.stringify(payload)
        } else {
          reqBody = capturedContext.body
        }

        const fetchOptions = {
          method: capturedContext.method,
          headers: capturedContext.headers,
          credentials: 'include',
        }
        if (capturedContext.method !== 'GET' && reqBody !== null) {
          fetchOptions.body = reqBody
        }

        const response = await originalFetch(reqUrl, fetchOptions)

        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText}`)
        }

        const resJson = await response.json()

        if (resJson.code !== undefined && resJson.code !== 200 && resJson.code !== 0) {
          addLog(`接口响应提示: ${resJson.msg || resJson.message || '未知'} (code: ${resJson.code})`, 'warn')
        }

        // 首次响应时动态修正总页数
        if (currentPage === 1) {
          const { totalCount, totalPages: calcPages } = extractTotalInfo(resJson, pageSize)
          if (calcPages !== null) {
            totalPages = Math.min(calcPages, maxPagesInput)
            addLog(`系统共查询到 ${totalCount ?? '未知'} 条${modeLabel}，预计抓取 ${totalPages} 页`)
          }
        }

        const pageList = extractReviewList(resJson)

        if (currentPage === 1 && pageList.length === 0) {
          const debugKeys =
            resJson && resJson.data ? Object.keys(resJson.data).join(', ') : Object.keys(resJson || {}).join(', ')
          addLog(`第 1 页未解析到列表数据，响应字段: [${debugKeys}]`, 'warn')
        } else {
          addLog(`第 ${currentPage} 页获取成功，取得 ${pageList.length} 条数据`)
        }

        if (pageList.length > 0) {
          allReviews.push(...pageList)
        }

        // 终止条件：无数据、已达总页数、或接口明确返回 hasMore === false
        const innerData = (resJson && resJson.data) || resJson
        const noMoreFlag = innerData && (innerData.hasMore === false || innerData.hasNext === false)
        if (pageList.length === 0 || currentPage >= totalPages || noMoreFlag || pageList.length < pageSize) {
          break
        }

        const delay = Math.floor(Math.random() * 1000 + 1500)
        addLog(`等待 ${delay}ms 后继续下一页...`)
        await sleep(delay)

        currentPage++
      }

      addLog(`抓取完成！共收集 ${allReviews.length} 条${modeLabel}，正在下载...`, 'success')
      exportToJson(allReviews, capturedContext.type)
    } catch (err) {
      addLog(`抓取过程中异常中断: ${err.message}`, 'error')
      console.error('[美团评价导出]', err)
    } finally {
      isExporting = false
      setExportBtnState(false)
    }
  }

  function exportToJson(data, type) {
    if (!data || data.length === 0) {
      addLog('暂无评价数据，跳过导出', 'warn')
      return
    }

    const isFolded = type === 'folded'
    const meta = {
      type: isFolded ? 'folded_reviews' : 'normal_reviews',
      exportTime: new Date().toLocaleString(),
      totalCount: data.length,
      records: data,
    }

    const jsonStr = JSON.stringify(meta, null, 2)
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')

    const timestamp = new Date()
      .toISOString()
      .replace(/[-:T.]/g, '')
      .slice(0, 14)
    const prefix = isFolded ? '美团折叠评价导出' : '美团评价导出'
    a.href = url
    a.download = `${prefix}_${timestamp}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    addLog(`JSON 文件 (${prefix}) 已导出成功！`, 'success')
  }

  // ----------------------------------------------------
  // 3. UI 悬浮面板、最小化与本地状态恢复
  // ----------------------------------------------------
  function initUI() {
    if (document.getElementById('mt-review-exporter-panel')) return

    const panel = document.createElement('div')
    panel.id = 'mt-review-exporter-panel'
    panel.innerHTML = `
            <style>
                #mt-review-exporter-panel {
                    position: fixed;
                    top: 80px;
                    right: 20px;
                    width: 320px;
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 8px;
                    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
                    z-index: 999999;
                    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
                    font-size: 13px;
                    color: #1e293b;
                    overflow: hidden;
                    user-select: none;
                }
                #mt-panel-header {
                    background: #f8fafc;
                    padding: 8px 12px;
                    font-weight: bold;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    cursor: move;
                    border-bottom: 1px solid #e2e8f0;
                }
                .mt-status-dot {
                    width: 8px;
                    height: 8px;
                    border-radius: 50%;
                    background: #ef4444;
                    display: inline-block;
                }
                .mt-status-dot.active {
                    background: #22c55e;
                }
                #mt-minimize-btn {
                    width: 22px;
                    height: 22px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    border-radius: 4px;
                    font-size: 14px;
                    font-weight: bold;
                    color: #64748b;
                    line-height: 1;
                    margin-left: 6px;
                }
                #mt-minimize-btn:hover {
                    background: #e2e8f0;
                    color: #0f172a;
                }
                #mt-panel-body {
                    padding: 12px 14px;
                    user-select: text;
                }
                .mt-mode-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: #f1f5f9;
                    padding: 5px 8px;
                    border-radius: 4px;
                    margin-bottom: 10px;
                    font-size: 12px;
                }
                .mt-mode-tag {
                    font-weight: bold;
                    color: #475569;
                }
                .mt-mode-tag.folded {
                    color: #d97706;
                }
                .mt-mode-tag.normal {
                    color: #2563eb;
                }
                .mt-form-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 10px;
                }
                .mt-form-row label {
                    color: #64748b;
                    font-size: 12px;
                }
                .mt-form-row input {
                    width: 80px;
                    padding: 4px 8px;
                    border: 1px solid #cbd5e1;
                    border-radius: 4px;
                    text-align: right;
                    font-size: 12px;
                    outline: none;
                }
                .mt-form-row input:focus {
                    border-color: #3b82f6;
                }
                #mt-export-btn {
                    width: 100%;
                    background: #ffc300;
                    color: #222222;
                    border: none;
                    border-radius: 4px;
                    padding: 8px;
                    font-weight: bold;
                    font-size: 13px;
                    cursor: pointer;
                    margin-bottom: 10px;
                    transition: background 0.2s;
                }
                #mt-export-btn:hover {
                    background: #e6b000;
                }
                #mt-export-btn:disabled {
                    background: #e2e8f0;
                    color: #94a3b8;
                    cursor: not-allowed;
                }
                #mt-log-container {
                    background: #0f172a;
                    color: #f8fafc;
                    border-radius: 4px;
                    padding: 8px;
                    height: 120px;
                    overflow-y: auto;
                    font-family: Menlo, Monaco, Consolas, monospace;
                    font-size: 11px;
                    line-height: 1.4;
                }
                .mt-log-item { margin-bottom: 4px; word-break: break-all; }
                .mt-log-time { color: #94a3b8; margin-right: 4px; }
                .mt-log-error { color: #f87171; }
                .mt-log-warn { color: #fbbf24; }
                .mt-log-success { color: #4ade80; }
                #mt-clear-log {
                    text-align: right;
                    font-size: 11px;
                    color: #94a3b8;
                    cursor: pointer;
                    margin-top: 4px;
                }
                #mt-clear-log:hover { color: #64748b; }

                #mt-min-badge {
                    position: fixed;
                    top: 80px;
                    right: 20px;
                    width: 44px;
                    height: 44px;
                    background: #ffffff;
                    border: 2px solid #ffc300;
                    border-radius: 50%;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
                    z-index: 999999;
                    display: none;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    font-size: 18px;
                    user-select: none;
                    transition: transform 0.15s ease;
                }
                #mt-min-badge:hover {
                    transform: scale(1.08);
                }
                #mt-min-badge .mt-badge-dot {
                    position: absolute;
                    top: 2px;
                    right: 2px;
                    width: 10px;
                    height: 10px;
                    border: 2px solid #fff;
                    border-radius: 50%;
                }
            </style>
            <div id="mt-panel-header">
                <div style="display: flex; align-items: center; gap: 6px;">
                    <span class="mt-status-dot" id="mt-status-dot"></span>
                    <span>评价导出器</span>
                </div>
                <div style="display: flex; align-items: center;">
                    <span id="mt-status-text" style="font-size: 11px; color: #94a3b8;">等待请求...</span>
                    <div id="mt-minimize-btn" title="最小化面板">—</div>
                </div>
            </div>
            <div id="mt-panel-body">
                <div class="mt-mode-bar">
                    <span style="color: #64748b;">当前识别模式</span>
                    <span id="mt-mode-tag" class="mt-mode-tag">未同步</span>
                </div>
                <div class="mt-form-row">
                    <label>最大抓取页数 (上限)</label>
                    <input type="number" id="mt-export-max-pages" min="1" max="1000" value="100" />
                </div>
                <div class="mt-form-row">
                    <label>单页数量 (pageSize)</label>
                    <input type="number" id="mt-export-page-size" min="10" max="100" value="20" />
                </div>
                <button id="mt-export-btn">开始抓取并导出 JSON</button>
                <div id="mt-log-container"></div>
                <div id="mt-clear-log">清空日志</div>
            </div>
        `
    document.body.appendChild(panel)

    const minBadge = document.createElement('div')
    minBadge.id = 'mt-min-badge'
    minBadge.title = '点击展开评价导出面板（支持拖拽）'
    minBadge.innerHTML = `
            <span>📋</span>
            <span class="mt-status-dot mt-badge-dot" id="mt-min-status-dot"></span>
        `
    document.body.appendChild(minBadge)

    restoreUIState(panel, minBadge)

    document.getElementById('mt-minimize-btn').addEventListener('click', () => {
      const rect = panel.getBoundingClientRect()
      let bLeft = rect.left + rect.width - 50
      let bTop = rect.top

      bLeft = Math.max(10, Math.min(bLeft, window.innerWidth - 60))
      bTop = Math.max(10, Math.min(bTop, window.innerHeight - 60))

      minBadge.style.left = `${bLeft}px`
      minBadge.style.top = `${bTop}px`
      minBadge.style.right = 'auto'

      panel.style.display = 'none'
      minBadge.style.display = 'flex'

      localStorage.setItem(STORAGE_KEY_MINIMIZED, 'true')
      saveElementPosition(STORAGE_KEY_BADGE_POS, bLeft, bTop)
    })

    minBadge.addEventListener('click', () => {
      if (minBadge._isDragging) return

      const savedPanelPos = getSavedPosition(STORAGE_KEY_PANEL_POS)
      let pLeft, pTop

      if (savedPanelPos) {
        pLeft = savedPanelPos.left
        pTop = savedPanelPos.top
      } else {
        const rect = minBadge.getBoundingClientRect()
        pLeft = rect.left - 270
        pTop = rect.top
      }

      pLeft = Math.max(10, Math.min(pLeft, window.innerWidth - 330))
      pTop = Math.max(10, Math.min(pTop, window.innerHeight - 300))

      panel.style.left = `${pLeft}px`
      panel.style.top = `${pTop}px`
      panel.style.right = 'auto'

      minBadge.style.display = 'none'
      panel.style.display = 'block'

      localStorage.setItem(STORAGE_KEY_MINIMIZED, 'false')
      saveElementPosition(STORAGE_KEY_PANEL_POS, pLeft, pTop)
    })

    document.getElementById('mt-export-btn').addEventListener('click', startScraping)
    document.getElementById('mt-clear-log').addEventListener('click', () => {
      document.getElementById('mt-log-container').innerHTML = ''
    })

    setupDraggable(panel, document.getElementById('mt-panel-header'), false, STORAGE_KEY_PANEL_POS)
    setupDraggable(minBadge, minBadge, true, STORAGE_KEY_BADGE_POS)

    // 若页面加载早期已捕获过请求，同步刷新 UI 状态
    if (capturedContext.ready) {
      updateUIStatus(true, capturedContext.type === 'folded' ? '折叠评论' : '常规评价')
    }

    addLog('面板初始化完成。支持【常规评价】与【折叠评论】自动识别。')
  }

  function saveElementPosition(key, left, top) {
    try {
      localStorage.setItem(key, JSON.stringify({ left, top }))
    } catch (e) {}
  }

  function getSavedPosition(key) {
    try {
      const val = localStorage.getItem(key)
      return val ? JSON.parse(val) : null
    } catch (e) {
      return null
    }
  }

  function restoreUIState(panel, minBadge) {
    const isMinimized = localStorage.getItem(STORAGE_KEY_MINIMIZED) === 'true'
    const panelPos = getSavedPosition(STORAGE_KEY_PANEL_POS)
    const badgePos = getSavedPosition(STORAGE_KEY_BADGE_POS)

    if (panelPos) {
      const left = Math.max(10, Math.min(panelPos.left, window.innerWidth - 330))
      const top = Math.max(10, Math.min(panelPos.top, window.innerHeight - 100))
      panel.style.left = `${left}px`
      panel.style.top = `${top}px`
      panel.style.right = 'auto'
    }

    if (badgePos) {
      const left = Math.max(10, Math.min(badgePos.left, window.innerWidth - 60))
      const top = Math.max(10, Math.min(badgePos.top, window.innerHeight - 60))
      minBadge.style.left = `${left}px`
      minBadge.style.top = `${top}px`
      minBadge.style.right = 'auto'
    }

    if (isMinimized) {
      panel.style.display = 'none'
      minBadge.style.display = 'flex'
    } else {
      panel.style.display = 'block'
      minBadge.style.display = 'none'
    }
  }

  function updateUIStatus(isReady, modeLabel = '') {
    const dot = document.getElementById('mt-status-dot')
    const minDot = document.getElementById('mt-min-status-dot')
    const text = document.getElementById('mt-status-text')
    const modeTag = document.getElementById('mt-mode-tag')

    if (isReady) {
      dot?.classList.add('active')
      minDot?.classList.add('active')
      if (text) {
        text.textContent = '已同步参数'
        text.style.color = '#16a34a'
      }
      if (modeTag && modeLabel) {
        modeTag.textContent = modeLabel
        modeTag.className = `mt-mode-tag ${capturedContext.type}`
      }
    } else {
      dot?.classList.remove('active')
      minDot?.classList.remove('active')
      if (text) {
        text.textContent = '等待请求...'
        text.style.color = '#94a3b8'
      }
      if (modeTag) {
        modeTag.textContent = '未同步'
        modeTag.className = 'mt-mode-tag'
      }
    }
  }

  function setExportBtnState(loading) {
    const btn = document.getElementById('mt-export-btn')
    if (btn) {
      btn.disabled = loading
      btn.textContent = loading ? '正在抓取中...' : '开始抓取并导出 JSON'
    }
  }

  function addLog(msg, type = 'info') {
    const container = document.getElementById('mt-log-container')
    if (!container) return

    const time = new Date().toTimeString().slice(0, 8)
    const logItem = document.createElement('div')
    logItem.className = 'mt-log-item'

    let typeClass = ''
    if (type === 'error') typeClass = 'mt-log-error'
    if (type === 'warn') typeClass = 'mt-log-warn'
    if (type === 'success') typeClass = 'mt-log-success'

    logItem.innerHTML = `<span class="mt-log-time">[${time}]</span><span class="${typeClass}">${escapeHtml(msg)}</span>`
    container.appendChild(logItem)
    container.scrollTop = container.scrollHeight
  }

  function escapeHtml(str) {
    return (str || '').replace(
      /[&<>"']/g,
      m =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[m]
    )
  }

  function setupDraggable(targetEl, handleEl, isBadge = false, storageKey = null) {
    let isDragging = false
    let hasMoved = false
    let startX, startY, initialLeft, initialTop

    handleEl.addEventListener('mousedown', e => {
      if (e.target.id === 'mt-minimize-btn') return

      isDragging = true
      hasMoved = false
      if (isBadge) targetEl._isDragging = false

      startX = e.clientX
      startY = e.clientY

      const rect = targetEl.getBoundingClientRect()
      initialLeft = rect.left
      initialTop = rect.top

      targetEl.style.right = 'auto'
      targetEl.style.left = `${initialLeft}px`
      targetEl.style.top = `${initialTop}px`

      const onMouseMove = moveEvt => {
        if (!isDragging) return
        const dx = moveEvt.clientX - startX
        const dy = moveEvt.clientY - startY

        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          hasMoved = true
          if (isBadge) targetEl._isDragging = true
        }

        let newLeft = initialLeft + dx
        let newTop = initialTop + dy

        const maxLeft = window.innerWidth - targetEl.offsetWidth - 10
        const maxTop = window.innerHeight - targetEl.offsetHeight - 10

        newLeft = Math.max(10, Math.min(newLeft, maxLeft))
        newTop = Math.max(10, Math.min(newTop, maxTop))

        targetEl.style.left = `${newLeft}px`
        targetEl.style.top = `${newTop}px`
      }

      const onMouseUp = () => {
        isDragging = false
        document.removeEventListener('mousemove', onMouseMove)
        document.removeEventListener('mouseup', onMouseUp)

        if (hasMoved && storageKey) {
          const rect = targetEl.getBoundingClientRect()
          saveElementPosition(storageKey, rect.left, rect.top)
        }

        if (isBadge && hasMoved) {
          setTimeout(() => {
            targetEl._isDragging = false
          }, 80)
        }
      }

      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
      e.preventDefault()
    })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUI)
  } else {
    initUI()
  }
})()
