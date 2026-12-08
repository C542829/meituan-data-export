// ==UserScript==
// @name         美团/大众点评商家后台数据导出工具
// @namespace    https://github.com/C542829/meituan-data-export
// @version      1.1.2
// @description  配置驱动的经营宝后台数据导出框架：支持「重发请求」与「原生翻页响应拦截」两种抓取策略（响应拦截含 URL 匹配 + 内容嗅探双通道），自动分页收集并导出 JSON；内置常规评价与折叠评论模块，新增导出列表仅需追加配置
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

  // 仅在承载具体业务页面的子 iframe 中运行，避免外层壳重复渲染面板
  if (window.top === window.self && location.pathname.includes('/app/merchant-platform/')) {
    return
  }

  // ----------------------------------------------------
  // 0. 模块配置中心：新增导出列表只需在此追加一个模块对象
  //    id           模块唯一标识（上下文记录与查找用）
  //    label        面板显示的模式名称
  //    strategy     抓取策略：
  //                   'replay' = 重发请求（捕获请求上下文后改写分页参数重发，适用于无反重放校验的接口）
  //                   'native' = 原生翻页（拦截页面自身请求的响应数据 + 驱动页面分页条翻页，
  //                               适用于 mtgsig/csec 反重放签名的接口，任何重发都会被拒）
  //    urlPatterns  请求 URL 命中特征（包含匹配，先注册先命中；用于模式识别与 replay 捕获）
  //    responseUrlPatterns  响应拦截精确匹配特征（native 策略用；缺省回落到 urlPatterns）
  //    pageParam / sizeParam  分页参数名兜底值（replay 策略用，优先自动识别捕获请求中的实际参数名）
  //    listKeys     响应中列表数组的字段候选（优先于通用候选）
  //    exportPrefix 导出文件名前缀
  //    jsonType     导出 JSON 元数据的 type 标识
  // ----------------------------------------------------
  const MODULES = [
    {
      id: 'normal_reviews',
      label: '常规评价',
      strategy: 'replay',
      urlPatterns: ['/gateway/merchant/review/list', '/merchant/review/list'],
      pageParam: 'pageNo',
      sizeParam: 'pageSize',
      listKeys: ['reviewDetails', 'reviewList'],
      exportPrefix: '美团评价导出',
      jsonType: 'normal_reviews',
    },
    {
      id: 'folded_reviews',
      label: '折叠评论',
      strategy: 'native',
      // 实测：评价管理页(内嵌视图)的 listV2 响应为空壳 {code,msg}，真正的数据接口未公开；
      // 响应捕获放宽到该前缀全部变体 + 内容嗅探兜底（见 matchNativeModule / sniffModuleFromContent）
      urlPatterns: ['/pcbottomshopreview/'],
      responseUrlPatterns: ['/pcbottomshopreview/'],
      pageParam: 'pageNo',
      sizeParam: 'pageSize',
      listKeys: ['bottomReviewList', 'foldReviewList', 'foldList', 'foldedReviews'],
      exportPrefix: '美团折叠评价导出',
      jsonType: 'folded_reviews',
    },
  ]

  // 通用兜底候选：模块配置的 listKeys 未命中时依次尝试
  const GENERIC_LIST_KEYS = ['list', 'records', 'items', 'comments', 'reviews']

  // 分页参数名的常见变体（replay 策略自动识别用，顺序即优先级）
  const PAGE_PARAM_CANDIDATES = ['pageNo', 'pageNum', 'page', 'pageIndex', 'currentPage']
  const SIZE_PARAM_CANDIDATES = ['pageSize', 'limit', 'size', 'perPage', 'rows']

  // 本地存储 Key
  const STORAGE_KEY_MINIMIZED = 'mt_exporter_is_minimized'
  const STORAGE_KEY_PANEL_POS = 'mt_exporter_panel_pos'
  const STORAGE_KEY_BADGE_POS = 'mt_exporter_badge_pos'

  // 按模块记忆已捕获的请求上下文（replay 策略用；同一页面捕获多个接口时互不覆盖）
  const capturedContexts = {} // moduleId -> context
  let activeModuleId = null // 面板当前选中的模块（默认 = 最新捕获）

  // 原生翻页策略的响应缓冲区（moduleId -> 按时间倒序的响应记录，最新在前）
  const nativeResponses = {} // moduleId -> [{seq, url, pageNo, pageSize, json, time}]
  let nativeSeq = 0

  let isExporting = false

  // ----------------------------------------------------
  // 1. 请求拦截：按 MODULES 配置自动识别列表接口
  // ----------------------------------------------------
  function matchModule(url) {
    if (!url) return null
    const lower = String(url).toLowerCase()
    for (const mod of MODULES) {
      if (mod.urlPatterns.some(pattern => lower.includes(pattern.toLowerCase()))) {
        return mod
      }
    }
    return null
  }

  // 仅拦截 native 策略模块的响应（replay 模块重发时复用自己捕获的上下文，无需响应）
  function matchNativeModule(url) {
    if (!url) return null
    const lower = String(url).toLowerCase()
    for (const mod of MODULES) {
      if (mod.strategy !== 'native') continue
      const patterns = mod.responseUrlPatterns || mod.urlPatterns
      if (patterns.some(pattern => lower.includes(pattern.toLowerCase()))) {
        return mod
      }
    }
    return null
  }

  // 内容嗅探：响应体中按模块专属列表字段命中即收录（仅用模块自带的 listKeys，不含通用兜底键，避免误收无关数据）
  function sniffModuleFromContent(json) {
    if (!json || typeof json !== 'object') return null
    for (const mod of MODULES) {
      if (mod.strategy !== 'native') continue
      const hit = findArrayDeep(json, mod.listKeys || [], 4)
      if (hit && hit.some(it => it && typeof it === 'object' && !Array.isArray(it))) {
        return mod
      }
    }
    return null
  }

  // 诊断日志：记录未命中模块的 API 请求路径（按 方法+路径 去重），用于发现真实数据端点
  const loggedRequestPaths = new Set()
  const TRACKER_PATH_PATTERN = /(\/log|\/track|\/beacon|\/collect|\/monitor|\/metric|\/statistic|\/report|\/counter|\/compass|\/jank|\/perform)/i
  const API_PATH_HINT_PATTERN = /(ajax|api|gateway|rpc|list|query|search|review|comment|rating|bottom|fold|growth|merchant|platform|order|shop)/i

  function logUnmatchedRequest(url, method) {
    try {
      const u = new URL(url, window.location.origin)
      if (u.origin !== window.location.origin) return // 只关注同源业务接口
      const path = u.pathname
      const lower = path.toLowerCase()
      if (TRACKER_PATH_PATTERN.test(lower)) return
      const isPost = method !== 'GET'
      if (!isPost && !API_PATH_HINT_PATTERN.test(lower)) return
      const key = `${method} ${path}`
      if (loggedRequestPaths.has(key)) return
      loggedRequestPaths.add(key)
      if (loggedRequestPaths.size <= 80) {
        const params = [...u.searchParams.keys()].filter(k => k !== 'mtgsig').join('&')
        addLog(`[请求] ${method} ${path}${params ? `?${params}` : ''}`)
      }
    } catch (e) {
      /* 忽略无法解析的 URL */
    }
  }

  function classifyBody(rawBody) {
    if (rawBody === null || rawBody === undefined || rawBody === '') return 'none'
    if (typeof rawBody === 'string') {
      const trimmed = rawBody.trim()
      if (!trimmed) return 'none'
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          JSON.parse(trimmed)
          return 'json'
        } catch (e) {
          return 'text'
        }
      }
      return 'form'
    }
    if (typeof FormData !== 'undefined' && rawBody instanceof FormData) return 'formData'
    if (typeof URLSearchParams !== 'undefined' && rawBody instanceof URLSearchParams) return 'form'
    if (typeof rawBody === 'object') return 'json'
    return 'text'
  }

  function recordContext(module, url, method, headers, body) {
    capturedContexts[module.id] = {
      url,
      method: (method || 'GET').toUpperCase(),
      headers: Object.assign({}, headers),
      body,
      bodyKind: classifyBody(body),
      updateTime: new Date(),
    }
    if (module.strategy !== 'native') {
      // native 模块的「就绪」状态由响应拦截驱动，避免请求一闪就把状态置绿误导用户
      activeModuleId = module.id
      syncModuleSelect()
      updateUIStatus(true, module.label)
    } else {
      syncModuleSelect()
    }
    addLog(`已同步【${module.label}】接口参数 (${capturedContexts[module.id].method})`)
  }

  function describeUrlForLog(url) {
    try {
      const u = new URL(url, window.location.origin)
      const params = [...u.searchParams.keys()].filter(k => k !== 'mtgsig').join('&')
      const query = params ? `?${params}` : ''
      return `${u.pathname}${query}`.slice(0, 140)
    } catch (e) {
      return String(url).slice(0, 140)
    }
  }

  function parsePageNoFromUrl(url) {
    try {
      const sp = new URL(url, window.location.origin).searchParams
      const raw = sp.get('pageNo') || sp.get('pageNum') || sp.get('page') || sp.get('pageIndex')
      return raw ? parseInt(raw, 10) || null : null
    } catch (e) {
      return null
    }
  }

  function parsePageSizeFromUrl(url) {
    try {
      const sp = new URL(url, window.location.origin).searchParams
      const raw = sp.get('pageSize') || sp.get('limit') || sp.get('size') || sp.get('perPage')
      return raw ? parseInt(raw, 10) || null : null
    } catch (e) {
      return null
    }
  }

  function recordNativeResponse(module, url, json, pageNoOverride = undefined) {
    if (!json || typeof json !== 'object') return
    const pageNo = pageNoOverride !== undefined ? pageNoOverride : parsePageNoFromUrl(url)
    const pageSize = parsePageSizeFromUrl(url)
    const list = (nativeResponses[module.id] = nativeResponses[module.id] || [])
    list.unshift({ seq: ++nativeSeq, url, pageNo, pageSize, json, time: new Date() })
    if (list.length > 30) list.length = 30

    if (!activeModuleId || activeModuleId === module.id) {
      activeModuleId = module.id
      syncModuleSelect()
      updateUIStatus(true, module.label)
    }
    addLog(`已拦截【${module.label}】响应 页码=${pageNo ?? '?'} ← ${describeUrlForLog(url)}`)
    const preview = JSON.stringify(json)
    addLog(`[响应预览] ${preview.slice(0, 220)}${preview.length > 220 ? '…' : ''}`)
  }

  function getActiveContext() {
    return activeModuleId ? capturedContexts[activeModuleId] : null
  }

  function getActiveModule() {
    return MODULES.find(m => m.id === activeModuleId) || null
  }

  // 劫持 Fetch
  const originalFetch = window.fetch
  window.fetch = async function (...args) {
    let [resource, config] = args
    let url = typeof resource === 'string' ? resource : resource && resource.url ? resource.url : ''
    let method = (config && config.method) || (resource && resource.method) || 'GET'
    let headers = (config && config.headers) || (resource && resource.headers) || {}
    let body = config && config.body !== undefined ? config.body : null

    const apiModule = matchModule(url)
    if (apiModule) {
      let plainHeaders = {}
      if (headers instanceof Headers) {
        headers.forEach((v, k) => {
          plainHeaders[k] = v
        })
      } else if (typeof headers === 'object') {
        plainHeaders = Object.assign({}, headers)
      }
      recordContext(apiModule, url, method, plainHeaders, body)
    } else {
      logUnmatchedRequest(url, method.toUpperCase())
    }

    const response = await originalFetch.apply(this, args)

    // native 策略：旁路收集页面自身请求返回的数据（URL 命中 + 内容嗅探双通道）
    try {
      const nativeModule = matchNativeModule(url)
      if (nativeModule && response.ok) {
        const clone = response.clone()
        clone
          .json()
          .then(json => recordNativeResponse(nativeModule, url, json))
          .catch(() => {})
      } else if (response.ok) {
        const clone = response.clone()
        clone
          .text()
          .then(text => {
            try {
              const json = JSON.parse(text)
              const sniffed = sniffModuleFromContent(json)
              if (sniffed) recordNativeResponse(sniffed, url, json, parsePageNoFromUrl(url))
            } catch (e) {
              /* 非 JSON 响应，忽略 */
            }
          })
          .catch(() => {})
      }
    } catch (e) {
      /* 旁路拦截失败不影响页面 */
    }

    return response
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
    const apiModule = matchModule(this._reqUrl)
    if (apiModule) {
      recordContext(apiModule, this._reqUrl, this._reqMethod, this._reqHeaders || {}, body)
    }
    const nativeModule = matchNativeModule(this._reqUrl)
    if (nativeModule) {
      this.addEventListener('load', () => {
        try {
          let json = null
          if (this.responseType === '' || this.responseType === 'text') {
            json = JSON.parse(this.responseText)
          } else if (this.responseType === 'json' && this.response) {
            json = this.response
          }
          if (json) recordNativeResponse(nativeModule, this._reqUrl, json)
        } catch (e) {
          /* 旁路拦截失败不影响页面 */
        }
      })
    } else {
      // 内容嗅探兜底：URL 未命中但响应体含模块列表字段时自动收录
      this.addEventListener('load', () => {
        try {
          let json = null
          if (this.responseType === '' || this.responseType === 'text') {
            json = JSON.parse(this.responseText)
          } else if (this.responseType === 'json' && this.response) {
            json = this.response
          }
          if (json) {
            const sniffed = sniffModuleFromContent(json)
            if (sniffed) recordNativeResponse(sniffed, this._reqUrl, json, parsePageNoFromUrl(this._reqUrl))
          }
        } catch (e) {
          /* 非 JSON 响应，忽略 */
        }
      })
    }
    // 诊断：记录未匹配模块的请求路径（去重），用于发现真实数据端点
    logUnmatchedRequest(this._reqUrl, (this._reqMethod || 'GET').toUpperCase())
    return originalSend.apply(this, [body])
  }

  // ----------------------------------------------------
  // 2. 数据解析（两种策略共用）
  // ----------------------------------------------------
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key)
  }

  // 深度搜索（BFS）：在对象树中按键名查找数组/数字，兼容网关+业务双层嵌套信封
  function findArrayDeep(root, keys, maxDepth = 4) {
    const keySet = new Set(keys)
    const queue = [[root, 0]]
    const seen = new Set()
    while (queue.length) {
      const [node, depth] = queue.shift()
      if (!node || typeof node !== 'object' || seen.has(node)) continue
      seen.add(node)
      for (const key of Object.keys(node)) {
        const val = node[key]
        if (Array.isArray(val) && keySet.has(key)) return val
        if (val && typeof val === 'object' && !Array.isArray(val) && depth < maxDepth) {
          queue.push([val, depth + 1])
        }
      }
    }
    return null
  }

  function findNumberDeep(root, keys, maxDepth = 4) {
    const keySet = new Set(keys)
    const queue = [[root, 0]]
    const seen = new Set()
    while (queue.length) {
      const [node, depth] = queue.shift()
      if (!node || typeof node !== 'object' || seen.has(node)) continue
      seen.add(node)
      for (const key of Object.keys(node)) {
        const val = node[key]
        if (typeof val === 'number' && keySet.has(key)) return val
        if (val && typeof val === 'object' && depth < maxDepth) {
          queue.push([val, depth + 1])
        }
      }
    }
    return null
  }

  // 启发式兜底：整棵树中最大的「对象数组」（明确记录命中路径，便于后续固化配置）
  function findLargestObjectArrayDeep(root, maxDepth = 5) {
    let best = null
    let bestLen = 0
    let bestPath = ''
    const walk = (node, depth, path) => {
      if (!node || typeof node !== 'object' || depth > maxDepth) return
      if (Array.isArray(node)) {
        const objItems = node.filter(it => it && typeof it === 'object' && !Array.isArray(it))
        if (objItems.length > bestLen) {
          bestLen = objItems.length
          best = objItems
          bestPath = path
        }
        return // 数组内不再下钻
      }
      for (const key of Object.keys(node)) walk(node[key], depth + 1, `${path}.${key}`)
    }
    walk(root, 0, '$')
    return best ? { items: best, path: bestPath } : null
  }

  // debug=true 时才输出启发式命中日志（探测循环中调用会传 false 避免刷屏）
  function extractListData(resJson, module, debug = false) {
    if (!resJson) return []
    const root = resJson.data !== undefined ? resJson.data : resJson

    if (Array.isArray(root)) return root
    if (root && typeof root === 'object') {
      const candidateKeys = [...((module && module.listKeys) || []), ...GENERIC_LIST_KEYS]
      const hit = findArrayDeep(root, candidateKeys, 4)
      if (hit) return hit

      const fallback = findLargestObjectArrayDeep(root, 5)
      if (fallback && fallback.items.length > 0) {
        if (debug) {
          addLog(
            `列表字段未按配置命中，启发式采用字段 ${fallback.path}（${fallback.items.length} 条），建议把该字段加入模块 listKeys`,
            'warn'
          )
        }
        return fallback.items
      }
    }
    return []
  }

  function extractTotalInfo(resJson, pageSize) {
    const root = resJson && resJson.data !== undefined ? resJson.data : resJson
    if (!root || typeof root !== 'object') return { totalCount: null, totalPages: null }

    const totalCount = findNumberDeep(root, ['totalSize', 'totalCount', 'total', 'recordCount', 'count'], 4)
    let totalPages = findNumberDeep(root, ['totalPage', 'totalPages', 'pageCount'], 4)
    if (totalPages === null && totalCount !== null && pageSize > 0) {
      totalPages = Math.ceil(totalCount / pageSize)
    }
    return { totalCount, totalPages }
  }

  function describeResponseKeys(resJson) {
    if (resJson && resJson.data && typeof resJson.data === 'object' && !Array.isArray(resJson.data)) {
      return Object.keys(resJson.data).join(', ')
    }
    return Object.keys(resJson || {}).join(', ')
  }

  // ----------------------------------------------------
  // 3. 策略一：重发请求（replay）—— 改写分页参数后重发捕获的请求
  // ----------------------------------------------------
  function applyPagedParams(container, page, size, module) {
    const pageKey = PAGE_PARAM_CANDIDATES.find(k => container.has(k)) || module.pageParam
    const sizeKey = SIZE_PARAM_CANDIDATES.find(k => container.has(k)) || module.sizeParam
    container.set(pageKey, String(page))
    container.set(sizeKey, String(size))
  }

  function buildPagedUrl(rawUrl, page, size, module) {
    const parsed = new URL(rawUrl, window.location.origin)
    applyPagedParams(parsed.searchParams, page, size, module)
    return parsed.toString()
  }

  // 在 POST JSON 载荷（顶层或一层嵌套对象）中定位分页参数所在对象
  function locatePagingObject(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload || {}
    if (PAGE_PARAM_CANDIDATES.some(k => hasOwn(payload, k))) return payload
    for (const value of Object.values(payload)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        if (PAGE_PARAM_CANDIDATES.some(k => hasOwn(value, k))) return value
      }
    }
    return payload
  }

  function buildPagedJson(rawBody, page, size, module) {
    const payload =
      typeof rawBody === 'string' ? JSON.parse(rawBody) : JSON.parse(JSON.stringify(rawBody || {}))
    const target = locatePagingObject(payload)
    const pageKey = PAGE_PARAM_CANDIDATES.find(k => hasOwn(target, k)) || module.pageParam
    const sizeKey = SIZE_PARAM_CANDIDATES.find(k => hasOwn(target, k)) || module.sizeParam
    target[pageKey] = page
    target[sizeKey] = size
    return JSON.stringify(payload)
  }

  // 依据捕获上下文的请求载体（GET Query / POST JSON / 表单 / FormData）构造分页请求
  function buildPagedRequest(context, page, size, module) {
    if (context.method === 'GET') {
      return { url: buildPagedUrl(context.url, page, size, module), body: undefined }
    }

    switch (context.bodyKind) {
      case 'json':
        return { url: context.url, body: buildPagedJson(context.body, page, size, module) }
      case 'form': {
        const sp = new URLSearchParams(typeof context.body === 'string' ? context.body : undefined)
        applyPagedParams(sp, page, size, module)
        return { url: context.url, body: sp.toString() }
      }
      case 'formData': {
        const fd = new FormData()
        for (const [key, value] of context.body.entries()) fd.append(key, value)
        applyPagedParams(fd, page, size, module)
        return { url: context.url, body: fd }
      }
      default:
        // POST 且 body 为空/纯文本：退化为改写 URL Query 参数（与 GET 同策略），原 body 原样保留
        return {
          url: buildPagedUrl(context.url, page, size, module),
          body: context.bodyKind === 'text' ? context.body : undefined,
        }
    }
  }

  async function runReplayScraping(module, context, maxPagesInput, pageSize) {
    const modeLabel = module.label
    const allItems = []
    let currentPage = 1
    let totalPages = maxPagesInput

    try {
      while (currentPage <= totalPages) {
        addLog(`正在抓取第 ${currentPage}/${totalPages} 页...`)

        const req = buildPagedRequest(context, currentPage, pageSize, module)

        const fetchOptions = {
          method: context.method,
          headers: context.headers,
          credentials: 'include',
        }
        if (context.method !== 'GET' && req.body !== undefined) {
          fetchOptions.body = req.body
        }

        const response = await originalFetch(req.url, fetchOptions)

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

        const pageList = extractListData(resJson, module)

        if (currentPage === 1 && pageList.length === 0) {
          addLog(`第 1 页未解析到列表数据，响应字段: [${describeResponseKeys(resJson)}]`, 'warn')
        } else {
          addLog(`第 ${currentPage} 页获取成功，取得 ${pageList.length} 条数据`)
        }

        if (pageList.length > 0) {
          allItems.push(...pageList)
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

      addLog(`抓取完成！共收集 ${allItems.length} 条${modeLabel}数据，正在下载...`, 'success')
      exportToJson(allItems, module)
    } catch (err) {
      addLog(`抓取过程中异常中断: ${err.message}`, 'error')
      console.error('[美团数据导出]', err)
    }
  }

  // ----------------------------------------------------
  // 4. 策略二：原生翻页（native）—— 拦截页面自身请求的响应 + 驱动页面分页条
  //    适用反重放接口：脚本绝不重发请求，翻页全部由页面原生完成
  // ----------------------------------------------------
  function dispatchClick(el) {
    const opts = { bubbles: true, cancelable: true, view: window }
    try {
      if (typeof PointerEvent === 'function') {
        el.dispatchEvent(new PointerEvent('pointerdown', opts))
      }
      el.dispatchEvent(new MouseEvent('mousedown', opts))
      if (typeof PointerEvent === 'function') {
        el.dispatchEvent(new PointerEvent('pointerup', opts))
      }
      el.dispatchEvent(new MouseEvent('mouseup', opts))
      el.click()
    } catch (e) {
      el.click()
    }
  }

  // 收集页面上「文本为纯数字的可见叶子元素」（页码条数字的候选）
  function collectNumericLeafElements() {
    const results = []
    const nodes = document.querySelectorAll('button, li, a, span, em, b, i, p, div')
    for (const el of nodes) {
      const text = (el.textContent || '').trim()
      if (!/^\d{1,4}$/.test(text)) continue
      // 叶子判断：直接子元素中不再有纯数字文本（避免取到容器）
      let hasNumericChild = false
      for (const child of el.children) {
        if (/^\d{1,4}$/.test((child.textContent || '').trim())) {
          hasNumericChild = true
          break
        }
      }
      if (hasNumericChild) continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      results.push(el)
    }
    return results
  }

  // 定位分页条：从数字元素向上找共同容器（覆盖 ≥2 个数字、且优先含「前往/›」者）
  function findPagerContext() {
    const numericEls = collectNumericLeafElements()
    if (numericEls.length < 2) return null

    const ancestorSets = new Map()
    for (const el of numericEls) {
      let node = el.parentElement
      for (let level = 0; node && level < 6; level++, node = node.parentElement) {
        const set = ancestorSets.get(node)
        if (set) {
          set.add(el)
        } else {
          ancestorSets.set(node, new Set([el]))
        }
      }
    }

    let best = null
    let bestScore = 0
    for (const [ancestor, set] of ancestorSets) {
      if (set.size < 2) continue
      const text = ancestor.textContent || ''
      let score = set.size * 10
      if (text.includes('前往')) score += 5
      if (text.includes('›') || text.includes('>') || text.includes('下一页')) score += 3
      if (score > bestScore) {
        bestScore = score
        best = ancestor
      }
    }
    if (!best) return null

    const numbers = new Map()
    for (const el of numericEls) {
      if (best.contains(el)) {
        numbers.set(parseInt((el.textContent || '').trim(), 10), el)
      }
    }

    let nextEl = null
    let prevEl = null
    for (const el of best.querySelectorAll('*')) {
      if (el.children.length > 0) continue
      const t = (el.textContent || '').trim()
      if (!nextEl && (t === '›' || t === '>' || t === '下一页')) nextEl = el
      if (!prevEl && (t === '‹' || t === '<' || t === '上一页')) prevEl = el
    }
    const gotoInput = best.querySelector('input[type=number]')

    return { scope: best, numbers, nextEl, prevEl, gotoInput }
  }

  function jumpViaGotoInput(input, pageNo) {
    try {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, String(pageNo))
      input.dispatchEvent(new Event('input', { bubbles: true }))
      const opts = { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter' }
      input.dispatchEvent(new KeyboardEvent('keydown', opts))
      input.dispatchEvent(new KeyboardEvent('keyup', opts))
      return true
    } catch (e) {
      return false
    }
  }

  // 驱动翻页到指定页码：页码数字按钮 → 前往输入框 → 下一页按钮（顺序降级）
  function turnToPage(pager, pageNo, expectSequential) {
    const target = pager.numbers.get(pageNo)
    if (target) {
      addLog(`点击页码按钮 ${pageNo} ...`)
      dispatchClick(target)
      return true
    }
    if (pager.gotoInput) {
      addLog(`未找到页码按钮 ${pageNo}，尝试「前往」输入框跳页...`)
      if (jumpViaGotoInput(pager.gotoInput, pageNo)) return true
    }
    if (pager.nextEl && expectSequential) {
      addLog(`未找到页码按钮 ${pageNo}，点击「下一页」控件...`)
      dispatchClick(pager.nextEl)
      return true
    }
    addLog(
      `无法定位页码 ${pageNo} 的翻页控件（识别到页码按钮: ${
        [...pager.numbers.keys()].sort((a, b) => a - b).join(', ') || '无'
      }）`,
      'warn'
    )
    return false
  }

  function waitForNativeResponse(moduleId, pageNo, sinceSeq, timeoutMs) {
    return (async () => {
      const deadline = Date.now() + timeoutMs
      while (Date.now() < deadline) {
        const list = nativeResponses[moduleId] || []
        const hit = list.find(r => r.pageNo === pageNo && r.seq > sinceSeq)
        if (hit) return hit
        await sleep(200)
      }
      return null
    })()
  }

  // 判断某条响应能否解析出列表数据（探测阶段关闭启发式日志，避免刷屏）
  function entryHasItems(module, entry) {
    return extractListData(entry.json, module, false).length > 0
  }

  // 从缓冲区挑出第 pageNo 页的响应：优先「页码匹配且有数据」；allowAnyFallback 仅用于第 1 页，
  // 且只接受页码未识别（null）的条目，避免把其他页的数据误标为本页
  function pickEntryForPage(module, pageNo, usedSeqs, allowAnyFallback) {
    const list = nativeResponses[module.id] || []
    for (const r of list) {
      if (r.pageNo === pageNo && !usedSeqs.has(r.seq) && entryHasItems(module, r)) return r
    }
    if (allowAnyFallback) {
      for (const r of list) {
        if (!usedSeqs.has(r.seq) && entryHasItems(module, r) && (r.pageNo === null || r.pageNo === pageNo)) {
          return r
        }
      }
    }
    return null
  }

  // 翻页后等待任何「带数据」的新响应（页码参数名未知时按到达顺序归位）
  function waitForEntryWithItems(module, sinceSeq, timeoutMs) {
    return (async () => {
      const deadline = Date.now() + timeoutMs
      while (Date.now() < deadline) {
        const list = nativeResponses[module.id] || []
        const hit = list.find(r => r.seq > sinceSeq && entryHasItems(module, r))
        if (hit) return hit
        await sleep(200)
      }
      return null
    })()
  }

  async function runNativeScraping(module, maxPagesInput) {
    const buffer = () => nativeResponses[module.id] || []

    if (buffer().length === 0) {
      addLog('尚未拦截到列表响应，请先确认列表页已加载出数据（首次加载会自动拦截）', 'error')
      return
    }

    addLog('原生翻页模式：脚本将驱动页面分页条自动翻页，抓取期间请勿手动操作页面...')

    try {
      const usedSeqs = new Set()

      // 1) 确保拿到第 1 页有数据的响应（缓冲区没有则点击页码 1 触发）
      let entry = pickEntryForPage(module, 1, usedSeqs, true)
      if (!entry) {
        const sinceSeq = nativeSeq
        const pager0 = findPagerContext()
        if (!pager0 || !turnToPage(pager0, 1, false)) {
          addLog('缓冲区中没有第 1 页数据响应，且无法驱动翻页，请回到第 1 页后重试', 'error')
          return
        }
        entry = await waitForEntryWithItems(module, sinceSeq, 10000)
        if (!entry) {
          addLog('点击页码 1 后未拦截到含数据的响应，请手动回到第 1 页后重试', 'error')
          return
        }
      }
      usedSeqs.add(entry.seq)

      // 2) 计算总页数：优先响应内的 total 字段（遍历全部候选响应），兜底用分页条上的最大页码
      const respPageSize = entry.pageSize || 10
      let totalCount = null
      let totalPages = null
      for (const r of buffer()) {
        const info = extractTotalInfo(r.json, r.pageSize || respPageSize)
        if (info.totalPages !== null || info.totalCount !== null) {
          totalCount = info.totalCount
          totalPages = info.totalPages
          break
        }
      }
      if (totalPages === null) {
        const pager = findPagerContext()
        if (pager && pager.numbers.size > 0) {
          totalPages = Math.max(...pager.numbers.keys())
          addLog(`响应中未识别总页数，按分页条估算共 ${totalPages} 页`)
        }
      }
      if (totalPages === null) totalPages = 1
      totalPages = Math.max(1, Math.min(totalPages, maxPagesInput))
      if (totalCount !== null) {
        addLog(`系统共查询到 ${totalCount} 条${module.label}，预计抓取 ${totalPages} 页`)
      } else {
        addLog(`预计抓取 ${totalPages} 页`)
      }

      // 3) 逐页收集：缓冲区已有该页数据则直接取，否则驱动翻页并等待含数据的新响应
      const collected = new Map() // pageNo -> items
      let lastRequestedPage = 1
      const firstList = extractListData(entry.json, module, true)
      addLog(`第 1 页数据就绪：${firstList.length} 条`)
      collected.set(1, firstList)
      if (firstList.length > 0 && firstList.length < respPageSize && 1 < totalPages) {
        addLog(`第 1 页数据不足一页，视为最后一页`)
        totalPages = 1
      }

      for (let p = 2; p <= totalPages; p++) {
        let pageEntry = pickEntryForPage(module, p, usedSeqs, false)
        if (!pageEntry) {
          const sinceSeq = nativeSeq
          const pager = findPagerContext()
          if (!pager || !turnToPage(pager, p, p === lastRequestedPage + 1)) {
            addLog(`第 ${p} 页无法翻页，已收集 ${collected.size} 页后停止`, 'warn')
            break
          }
          pageEntry = await waitForEntryWithItems(module, sinceSeq, 12000)
          if (!pageEntry) {
            addLog(`第 ${p} 页翻页后未拦截到含数据的响应（超时 12s），已收集 ${collected.size} 页后停止`, 'warn')
            break
          }
          const turnDelay = Math.floor(Math.random() * 500 + 500)
          await sleep(turnDelay)
        }
        usedSeqs.add(pageEntry.seq)
        lastRequestedPage = p

        const pageList = extractListData(pageEntry.json, module, true)
        addLog(`第 ${p} 页数据就绪：${pageList.length} 条`)
        collected.set(p, pageList)
        if (pageList.length > 0 && pageList.length < respPageSize && p < totalPages) {
          addLog(`第 ${p} 页数据不足一页，视为最后一页`)
          break
        }
      }

      // 4) 按页码升序合并导出
      const allItems = [...collected.keys()].sort((a, b) => a - b).flatMap(k => collected.get(k) || [])
      addLog(`抓取完成！共收集 ${allItems.length} 条${module.label}数据，正在下载...`, 'success')
      exportToJson(allItems, module)
    } catch (err) {
      addLog(`抓取过程中异常中断: ${err.message}`, 'error')
      console.error('[美团数据导出]', err)
    }
  }

  // ----------------------------------------------------
  // 5. 导出入口：按模块策略分发
  // ----------------------------------------------------
  async function startScraping() {
    const module = getActiveModule()
    const context = getActiveContext()

    if (!module || (!context && (nativeResponses[module.id] || []).length === 0)) {
      addLog('未捕获到列表接口请求，请在页面上切换一次分页或点击查询！', 'error')
      return
    }

    if (isExporting) {
      addLog('抓取任务正在进行中，请勿重复点击', 'warn')
      return
    }

    const maxPagesInput = parseInt(document.getElementById('mt-export-max-pages').value, 10) || 100
    const pageSize = parseInt(document.getElementById('mt-export-page-size').value, 10) || 20

    isExporting = true
    setExportBtnState(true)
    addLog(`开始抓取【${module.label}】...`)
    try {
      if (module.strategy === 'native') {
        await runNativeScraping(module, maxPagesInput)
      } else {
        if (!context) {
          addLog('未捕获到该模块的请求上下文，请先在页面上触发一次列表请求！', 'error')
          return
        }
        await runReplayScraping(module, context, maxPagesInput, pageSize)
      }
    } finally {
      isExporting = false
      setExportBtnState(false)
    }
  }

  function exportToJson(data, module) {
    if (!data || data.length === 0) {
      addLog('暂无数据，跳过导出', 'warn')
      return
    }

    const meta = {
      type: module ? module.jsonType : 'unknown',
      strategy: module ? module.strategy : 'unknown',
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
    const prefix = module ? module.exportPrefix : '美团数据导出'
    a.href = url
    a.download = `${prefix}_${timestamp}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    addLog(`JSON 文件（${prefix}）已导出成功！`, 'success')
  }

  // ----------------------------------------------------
  // 6. UI 悬浮面板、最小化与本地状态恢复
  // ----------------------------------------------------
  function formatClock(date) {
    return date instanceof Date ? date.toTimeString().slice(0, 8) : ''
  }

  // 渲染「导出目标」下拉框：列出本页面已捕获参数的模块
  function syncModuleSelect() {
    const select = document.getElementById('mt-module-select')
    if (!select) return

    const target = activeModuleId
    select.innerHTML = ''

    const ids = Object.keys(capturedContexts)
    if (ids.length === 0) {
      const opt = document.createElement('option')
      opt.value = ''
      opt.textContent = '未同步（先在列表页触发请求）'
      select.appendChild(opt)
      select.disabled = true
      return
    }

    select.disabled = false
    for (const id of ids) {
      const mod = MODULES.find(m => m.id === id)
      if (!mod) continue
      const opt = document.createElement('option')
      opt.value = id
      opt.textContent = `${mod.label}（同步于 ${formatClock(capturedContexts[id].updateTime)}）`
      if (id === target) opt.selected = true
      select.appendChild(opt)
    }
  }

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
                #mt-module-select {
                    max-width: 175px;
                    padding: 3px 6px;
                    border: 1px solid #cbd5e1;
                    border-radius: 4px;
                    font-size: 12px;
                    background: #ffffff;
                    color: #1e293b;
                    outline: none;
                }
                #mt-module-select:disabled {
                    color: #94a3b8;
                    background: #f1f5f9;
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
                .mt-form-row input:disabled {
                    background: #f1f5f9;
                    color: #94a3b8;
                    cursor: not-allowed;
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
                    <span>美团数据导出器</span>
                </div>
                <div style="display: flex; align-items: center;">
                    <span id="mt-status-text" style="font-size: 11px; color: #94a3b8;">等待请求...</span>
                    <div id="mt-minimize-btn" title="最小化面板">—</div>
                </div>
            </div>
            <div id="mt-panel-body">
                <div class="mt-mode-bar">
                    <span style="color: #64748b;">导出目标</span>
                    <select id="mt-module-select" disabled>
                        <option value="">未同步</option>
                    </select>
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
    minBadge.title = '点击展开数据导出面板（支持拖拽）'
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

    // 导出目标切换：在已捕获参数的模块之间切换，互不影响
    const moduleSelect = document.getElementById('mt-module-select')
    moduleSelect.addEventListener('change', () => {
      activeModuleId = moduleSelect.value || null
      const mod = getActiveModule()
      if (mod) {
        updateUIStatus(true, mod.label)
        addLog(`已切换至【${mod.label}】的已捕获参数`)
      }
    })

    setupDraggable(panel, document.getElementById('mt-panel-header'), false, STORAGE_KEY_PANEL_POS)
    setupDraggable(minBadge, minBadge, true, STORAGE_KEY_BADGE_POS)

    syncModuleSelect()
    syncPageSizeInputState()

    // 若页面加载早期已捕获过请求，同步刷新 UI 状态
    if (activeModuleId && getActiveContext()) {
      const mod = getActiveModule()
      updateUIStatus(true, mod ? mod.label : '')
    }

    addLog(`面板初始化完成。已注册模块：${MODULES.map(m => m.label).join('、')}。`)
  }

  // 原生翻页模式下「单页数量」由页面自身控制，禁用输入框避免误解
  function syncPageSizeInputState() {
    const input = document.getElementById('mt-export-page-size')
    if (!input) return
    const mod = getActiveModule()
    const isNative = !!(mod && mod.strategy === 'native')
    input.disabled = isNative
    input.title = isNative ? '原生翻页模式：每页条数由页面自身控制' : ''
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

    if (isReady) {
      dot?.classList.add('active')
      minDot?.classList.add('active')
      if (text) {
        text.textContent = modeLabel ? `已同步【${modeLabel}】` : '已同步参数'
        text.style.color = '#16a34a'
      }
    } else {
      dot?.classList.remove('active')
      minDot?.classList.remove('active')
      if (text) {
        text.textContent = '等待请求...'
        text.style.color = '#94a3b8'
      }
    }
    syncPageSizeInputState()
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
