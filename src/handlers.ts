import { AllMiddlewareArgs, SlackEventMiddlewareArgs } from '@slack/bolt'
import { Browser } from './browser'
import { Redash } from './redash'

type Middleware = (
  args: AllMiddlewareArgs & {
    message: Pick<SlackEventMiddlewareArgs<'message'>['message'], 'channel'>
  },
) => Promise<void>

export type Handler = (ctx: { redash: Redash; browser: Browser }) => Middleware
export type CommandOptions = { width: number; height: number }
type QueryResultData = Awaited<ReturnType<Redash['getQueryResult']>>['query_result']['data']

function prepareOptions(input: string): CommandOptions {
  const regex = /rb_(\w+)=([\w\d]+)/g

  const args = {}
  let match
  while ((match = regex.exec(input)) !== null) {
    const [_, key, value] = match
    args[key] = value
  }

  const options: CommandOptions = {
    width: parseInt(args['width']) || 1024,
    height: parseInt(args['height']) || 360,
  }

  return options
}

function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }

  const text = String(value)
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

function buildCsv(result: QueryResultData): string {
  const headers = result.columns.map(({ friendly_name }) => escapeCsvField(friendly_name)).join(',')
  const rows = result.rows.map((row) =>
    result.columns.map(({ name }) => escapeCsvField(row[name])).join(','),
  )

  return [headers].concat(rows).join('\n')
}

export const handleRecordChart: Handler = ({ redash, browser }) => {
  return async ({ context, client, message }) => {
    const [originalUrl, queryId, visualizationId]: string[] = context.matches
    await client.chat.postMessage({
      text: `Taking screenshot of ${originalUrl}`,
      channel: message.channel,
    })

    const query = await redash.getQuery(queryId)
    const visualization = query.visualizations.find((vis) => vis.id.toString() === visualizationId)

    const embedUrl = `${redash.alias}/embed/query/${queryId}/visualization/${visualizationId}?api_key=${redash.apiKey}`
    const filename = `${query.name}-${visualization?.name}-query-${queryId}-visualization-${visualizationId}.png`

    const options = prepareOptions(context.matches.input)
    const file = await browser.capture(embedUrl, options.width, options.height)
    client.files.uploadV2({
      channel_id: message.channel,
      filename,
      file,
    })
  }
}

export const handleRecordDashboardLegacy: Handler = ({ redash, browser }) => {
  return async ({ client, context, message }) => {
    const [originalUrl, dashboardSlug]: string[] = context.matches
    await client.chat.postMessage({
      text: `Taking screenshot of ${originalUrl}`,
      channel: message.channel,
    })

    const dashboard = await redash.getDashboardLegacy(dashboardSlug)
    const filename = `${dashboard.name}-dashboard-${dashboardSlug}.png`
    const options = prepareOptions(context.matches.input)
    const file = await browser.capture(dashboard.public_url, options.width, options.height)
    client.files.uploadV2({
      channel_id: message.channel,
      filename,
      file,
    })
  }
}

export const handleRecordDashboard: Handler = ({ redash, browser }) => {
  return async ({ client, context, message }) => {
    const [originalUrl, dashboardId, dashboardSlug]: string[] = context.matches
    await client.chat.postMessage({
      text: `Taking screenshot of ${originalUrl}`,
      channel: message.channel,
    })

    const dashboard = await redash.getDashboard(dashboardId)
    const filename = `${dashboard.name}-dashboard-${dashboardId}-${dashboardSlug}.png`
    if (dashboard.public_url) {
      const options = prepareOptions(context.matches.input)
      const file = await browser.capture(dashboard.public_url, options.width, options.height)
      client.files.uploadV2({
        channel_id: message.channel,
        filename,
        file,
      })
    } else {
      await client.chat.postMessage({
        text: `ERROR: ${originalUrl} is not publihed.`,
        channel: message.channel,
      })
    }
  }
}

export const handleRecordTable: Handler = ({ redash }) => {
  return async ({ context, client, message }) => {
    const [originalUrl, queryId]: string[] = context.matches
    const query = await redash.getQuery(queryId)
    const result = (await redash.getQueryResult(queryId)).query_result.data
    const csv = buildCsv(result)
    const filename = `${query.name}-query-${queryId}.csv`

    await client.chat.postMessage({
      text: `Posting CSV of ${originalUrl}`,
      channel: message.channel,
    })
    await client.files.uploadV2({
      channel_id: message.channel,
      filename,
      file: Buffer.from(csv, 'utf8'),
    })
  }
}
