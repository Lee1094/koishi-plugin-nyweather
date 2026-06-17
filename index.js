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
    // 图片模式：获取API返回的图片URL，转成QQ可显示的图片消息
    const resp = await ctx.http.get(url, { responseType: 'text' })
    const data = typeof resp === 'string' ? resp : resp.data
    const body = typeof data === 'string' ? JSON.parse(data) : data

    if (body.success !== false && (body.data || body.url)) {
      const imgUrl = body.data || body.url || data
      // API直接返回图片URL
      if (imgUrl.match(/^https?:\/\/.*\.(png|jpg|jpeg|gif|webp)/i)) {
        return `<image url="${imgUrl}"/>`
      }
      // API返回HTML，可能嵌入了图片
      const imgMatch = imgUrl.match(/https?:\/\/[^"'\s<>]+\.(png|jpg|jpeg|gif|webp)/i)
      if (imgMatch) {
        return `<image url="${imgMatch[0]}"/>`
      }
    }
    // 图片获取失败，降级为文本
    params.format = 'text'
    const fallbackUrl = 'https://api.nycnm.cn/api/v2/weather?' + new URLSearchParams(params).toString()
    const fbResp = await ctx.http.get(fallbackUrl, { responseType: 'text' })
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
