const { Schema } = require('koishi')

const Config = Schema.object({
  api_key: Schema.string()
    .default('')
    .description('柠柚API密钥（可不填）'),
  default_format: Schema.union(['text', 'image'])
    .default('image')
    .description('默认返回格式：text 文本 / image 图片'),
})

async function queryWeather(ctx, config, city, days) {
  const params = { query: city, format: config.default_format }
  if (config.api_key) params.apikey = config.api_key
  if (days >= 2) {
    params.action = 'forecast'
    params.days = Math.min(days, 8)
  }

  const url = 'https://api.nycnm.cn/api/v2/weather?' + new URLSearchParams(params).toString()

  if (config.default_format === 'image') {
    const resp = await ctx.http.get(url, {
      responseType: 'arraybuffer',
      headers: { 'Accept': 'image/*' },
    })
    const buf = Buffer.from(resp.data || resp)
    // 前4字节是PNG头，说明API直接返回了图片
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
      const base64 = buf.toString('base64')
      return `<image url="base64://${base64}"/>`
    }
    // 否则尝试作为文本/JSON解析，再降级
    const text = buf.toString('utf-8')
    try {
      const body = JSON.parse(text)
      if (body.data || body.url) {
        const imgUrl = body.data || body.url
        if (typeof imgUrl === 'string' && /^https?:/.test(imgUrl)) {
          return `<image url="${imgUrl}"/>`
        }
      }
    } catch (_) {
      // JSON解析失败，可能已经是错误文本
      if (text.includes('error') || text.includes('失败')) return text
    }
    // 降级为文本
    params.format = 'text'
    const fbUrl = 'https://api.nycnm.cn/api/v2/weather?' + new URLSearchParams(params).toString()
    const fbResp = await ctx.http.get(fbUrl, { responseType: 'text' })
    const fbData = typeof fbResp === 'string' ? fbResp : fbResp.data
    return typeof fbData === 'string' ? fbData : String(fbData)
  }

  // 文本模式
  const resp = await ctx.http.get(url, { responseType: 'text' })
  const data = typeof resp === 'string' ? resp : resp.data
  return typeof data === 'string' ? data : String(data)
}

function apply(ctx, config) {
  ctx.command('nyweather [city] [days:number]', '查询天气')
    .alias('天气')
    .action(async ({ session }, city, days) => {
      if (!city) {
        return '请输入城市名，例如：天气 北京\n查询多天预报：天气 北京 3（最多8天）'
      }
      if (!days || days <= 0) days = 1

      try {
        return await queryWeather(ctx, config, city, days)
      } catch (e) {
        return '天气查询失败: ' + (e.message || String(e))
      }
    })
}

module.exports = { Config, apply }
