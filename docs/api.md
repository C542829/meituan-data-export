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
