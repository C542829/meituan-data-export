# 美团经营宝后台api说明文档

## 获取被折叠的评论列表接口

### 美团评价

```js
fetch(
  'https://e.dianping.com/review/app/index/ajax/pcbottomshopreview/listV2?platform=1&shopIdStr=1741196480&startDate=2026-12-01&endDate=2026-12-08&pageNo=2&pageSize=10&yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1796696495939%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%22JSjo6xsTn54nnY6SH9Ir8aVdTJIStJ566nDYg5h82rZnWtQtWqAlhRYjNIM6TguxVmS5a16BETq82mvpZu0TA5HZ%22%2C%22a6%22%3A%22hs1.6wcHm2cSxh%2FgKDXz%2BN7d0vpFcfhTZjW3Z2i7%2F2BrLOwcuGGAU3LcXfSDGnN8y%2FnOyXzTgESxrohgdnByKectbioQO1%2BchMTKSb9lPv6e2vIngLSkIrG%2BeQvqxNsjI578f%22%2C%22a8%22%3A%22a6d6955b8e04619096bd10109bde66f0%22%2C%22a9%22%3A%224.3.0%2C9%2C94%22%2C%22a10%22%3A%2259%22%2C%22x0%22%3A4%2C%22d1%22%3A%22d6209741756ffe83358e916ba34f69c4%22%7D',
  {
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
    },
    referrer: 'https://e.dianping.com/vg-platform-reviewmanage/fold-comments/index.html?shopId=1741196480&platform=0',
    body: null,
    method: 'GET',
    mode: 'cors',
    credentials: 'include',
  }
)
```

### 点评评论

```js
fetch(
  'https://e.dianping.com/review/app/index/ajax/pcbottomshopreview/listV2?platform=0&shopIdStr=1741196480&startDate=2026-12-01&endDate=2026-12-08&pageNo=1&pageSize=10&yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1796697020937%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%22vU6dNTRxJja0YOm%2BN%2BXPzvifOheIEv1hFredqFo43zgqEvzJGeqda%2FJZs12PkWe0FVlfSgfy3f84wCeAh8L3HbOA%22%2C%22a6%22%3A%22hs1.6iRnfxGTajEHCptANmHsJxQ95vfVPJWzCxYJFsFJy4xO%2FzlxAbNCzh%2F9E09a3FeV7ab9drzqKRxQv%2FkKL4f3lnmDuYvaAALS1lCLGP71HRA5T8TlSi6XoDjws5%2Bh7Sdoi%22%2C%22a8%22%3A%223c28caae2a90f799734891d6f591188e%22%2C%22a9%22%3A%224.3.0%2C9%2C94%22%2C%22a10%22%3A%2259%22%2C%22x0%22%3A4%2C%22d1%22%3A%22b957430e2773fc764aafd8499e24bf71%22%7D',
  {
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
    },
    referrer: 'https://e.dianping.com/vg-platform-reviewmanage/fold-comments/index.html?shopId=1741196480&platform=0',
    body: null,
    method: 'GET',
    mode: 'cors',
    credentials: 'include',
  }
)
```

## 星级评分

```js
fetch(
  'https://e.dianping.com/gateway/mzlgrowth/api/common/pc/starModule?shopId=808652919&sourceType=1&authType=Epassport&yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1789898588207%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%22urb29y6yAzYfCXsR%2BW8ngMPac9hpxlD2o2H1gSWu1ZdmhBCA4hkw4IB45Ij5LoDtph%2FMSnGA16Vc0L7ks1bKsyHgD8h%3D%22%2C%22a6%22%3A%22hs1.604xG8cvCWPHZ2iPpUpB1jpHePfJTQ5iU6VMTd%2BJYs8WD6%2FAHzYI8t4IwceGZVGFrGDs2EjDJRmPdhmOa%2B8Yz4oYXqCWG5DtTKnGIBJ4025%2BHKbi0sNsoX8h5x7EQ48Rn%22%2C%22a8%22%3A%222d2de7a83c9330b0263bdf486fbe44b4%22%2C%22a9%22%3A%224.3.0%2C9%2C200%22%2C%22a10%22%3A%228d%22%2C%22x0%22%3A4%2C%22d1%22%3A%2295ceafb72144fa6e78b2503bb48a55ca%22%7D',
  {
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
      'sec-ch-ua': '"Chromium";v="152", "Not?A_Brand";v="24", "Google Chrome";v="152"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site',
    },
    referrer: 'https://m.dianping.com/',
    body: null,
    method: 'GET',
    mode: 'cors',
    credentials: 'include',
  }
)
```

## 等级

```js
fetch(
  'https://e.dianping.com/gateway/mzlgrowth/api/common/pc/gradeModule?shopId=808652919&sourceType=1&authType=Epassport&yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1789898588206%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%22eU0sCq6AbYiXoBJgJXQIZqG6G9XRvk%2FjOZfyJCKYetLm4c1ngUYTmhHBkeSmKYfgyXWsZeaEwIxkGBXngYzlRj3%2BZcF%3D%22%2C%22a6%22%3A%22hs1.604xG8cvCWPHZ2iPpUpB1jpHePfJTQ5iU6VMTd%2BJYs8WD6%2FAHzYI8t4IwceGZVGFrGDs2EjDJRmPdhmOa%2B8Yz4oYXqCWG5DtTKnGIBJ4025%2BHKbi0sNsoX8h5x7EQ48Rn%22%2C%22a8%22%3A%22377efa6bf93d9510359db767537953ca%22%2C%22a9%22%3A%224.3.0%2C9%2C200%22%2C%22a10%22%3A%228d%22%2C%22x0%22%3A4%2C%22d1%22%3A%22b9745b776c05ab6f0992da1fd571f00a%22%7D',
  {
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
      'sec-ch-ua': '"Chromium";v="152", "Not?A_Brand";v="24", "Google Chrome";v="152"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site',
    },
    referrer: 'https://m.dianping.com/',
    body: null,
    method: 'GET',
    mode: 'cors',
    credentials: 'include',
  }
)
```

## 经营评分

```js
fetch(
  'https://e.dianping.com/gateway/mzlgrowth/api/common/pc/scoreModule?shopId=808652919&sourceType=1&authType=Epassport&yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1789898587868%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%221xMiTDwFGVg8liznajwAnw7869S8MNNN1O5kw2GS2EEh6qi96VM%2Fk4x%2BZbE0y%2FlOesu7dUbCljIL1wk2%2FTQdqaWd9DG%3D%22%2C%22a6%22%3A%22hs1.604xG8cvCWPHZ2iPpUpB1jpHePfJTQ5iU6VMTd%2BJYs8WD6%2FAHzYI8t4IwceGZVGFrGDs2EjDJRmPdhmOa%2B8Yz4oYXqCWG5DtTKnGIBJ4025%2BHKbi0sNsoX8h5x7EQ48Rn%22%2C%22a8%22%3A%22ab0dc16d31c6ebef85db547d38b0ee6d%22%2C%22a9%22%3A%224.3.0%2C9%2C200%22%2C%22a10%22%3A%228d%22%2C%22x0%22%3A4%2C%22d1%22%3A%2254e287272566ce4981174a0171844961%22%7D',
  {
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'zh-CN,zh;q=0.9',
      'cache-control': 'no-cache',
      pragma: 'no-cache',
      'sec-ch-ua': '"Chromium";v="152", "Not?A_Brand";v="24", "Google Chrome";v="152"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site',
    },
    referrer: 'https://m.dianping.com/',
    body: null,
    method: 'GET',
    mode: 'cors',
    credentials: 'include',
  }
)
```

## 门店列表接口（2026-12-08 新增）

打开「选择适用门店」弹窗时由页面原生发起；`bizType=dp_review_management` 对应评价管理场景。

### 请求

```js
fetch("https://e.dianping.com/gateway/merchant/general/shoplist?yodaReady=h5&csecplatform=4&csecversion=4.3.0&mtgsig=%7B%22a1%22%3A%221.2%22%2C%22a2%22%3A1796710874582%2C%22a3%22%3A%22xw28470v34225ux0y0v87zv11u8x307880u31w540vy979584zzxu5y7%22%2C%22a5%22%3A%2269BPcRYiJumzWB7H%2FjeiYW6Y6yRHcW1Xfk0t9htau8jVFD0hfwauHMchg%2FLZp4RIheiPvvUnCIK0dyAYy6TBnnGreeV%3D%22%2C%22a6%22%3A%22hs1.6t%2FpQw0eYMbOeSLObG%2BrAcKObIud2pW%2BdoXtmrxKAJLUsjNTdUe%2FwcGyavYyrdkhHq%2FFQYtOEpOrcP%2F5oz15lOiV8M%2BOYm%2BD4QmPGR57ilupA1ao2aj2Xt4W3PmS6qpHu%22%2C%22a8%22%3A%22ba38a22a3e434bd1472750d3bcd36ebd%22%2C%22a9%22%3A%224.3.0%2C9%2C63%22%2C%22a10%22%3A%22cc%22%2C%22x0%22%3A4%2C%22d1%22%3A%22d9a7339b8cca67e8a99f0a3d556d546d%22%7D", {
  "headers": {
    "accept": "application/json, text/plain, */*",
    "accept-language": "zh-CN,zh;q=0.9",
    "cache-control": "no-cache",
    "content-type": "application/json",
    "pragma": "no-cache"
  },
  "referrer": "https://e.dianping.com/app/merchant-platform/7dfe97aa7164460?iUrl=Ly9lLmRpYW5waW5nLmNvbS92Zy1wbGF0Zm9ybS1yZXZpZXdtYW5hZ2UvcmF0aW5nLW1hbmFnZW1lbnQvaW5kZXguaHRtbA",
  "body": "{\"bizType\":\"dp_review_management\",\"device\":\"pc\",\"keyword\":\"\",\"pageNum\":1,\"pageSize\":50,\"cityId\":410100}",
  "method": "POST",
  "mode": "cors",
  "credentials": "include"
});
```

### 关键参数

| 参数 | 值 | 说明 |
|---|---|---|
| bizType | `dp_review_management` | 评价管理场景的门店列表 |
| device | `pc` | 固定值 |
| keyword | `""` | 门店名/门店ID搜索关键字 |
| pageNum / pageSize | `1` / `50` | 分页（当前 13 家门店单页足够） |
| cityId | `"0"`（字符串） | **`"0"` = 全部区域**；传具体城市代码（如 `410100`）则只返回该市门店。脚本统一按「全部」取数 |

### 脚本使用方式

脚本不直接重发该请求（受 mtgsig 反重放限制），而是**旁路拦截页面自身发起的响应**（打开门店弹窗时触发）。为保证不限区域，脚本会先在弹窗左侧城市列表点击「全部」，让页面以 `cityId="0"` 原生重新请求，拦截后的门店名列表即为跨城市全量；弹窗 DOM 文本读取仅作为兜底。
