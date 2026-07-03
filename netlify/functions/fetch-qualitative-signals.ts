import { schedule } from '@netlify/functions'
import Anthropic from '@anthropic-ai/sdk'
import { sql } from '../lib/db.js'
import { withFetchLog } from '../lib/log.js'

const anthropic = new Anthropic()

const CATEGORIES = [
  {
    key: 'gpu_lead_times',
    prompt:
      'Research current Nvidia AI GPU (H100/B200/GB200) lead times and order-book commentary from the last two weeks. ' +
      'Look for analyst notes, supply chain reporting, or Nvidia statements about order backlog shortening or lengthening.',
  },
  {
    key: 'enterprise_nrr',
    prompt:
      'Research recent data (last one to two months) on enterprise AI pilot-to-production conversion rates and net revenue retention ' +
      'for AI-native SaaS / enterprise copilot products. Look for MIT, Bain, a16z, or similar enterprise AI adoption surveys, and vendor earnings commentary on AI product renewal/seat contraction.',
  },
] as const

type Signal = {
  category: string
  claim: string
  confidence: 'low' | 'medium' | 'high'
  source_urls: string[]
}

function extractJsonArray(text: string): unknown[] {
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) throw new Error('no JSON array found in model response')
  return JSON.parse(match[0])
}

async function researchCategory(category: string, prompt: string): Promise<Signal[]> {
  const response = await anthropic.messages.create({
    model: 'claude-opus-4-8',
    max_tokens: 2048,
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 6 }],
    system:
      'You are a research assistant building a leading-indicator tracker for AI infrastructure overbuild risk. ' +
      'Use web search to find current, cited information. When you have enough evidence, respond with ONLY a JSON array ' +
      '(no prose, no markdown fences) of 1-3 objects shaped like: ' +
      '{"claim": string, "confidence": "low"|"medium"|"high", "source_urls": string[]}. ' +
      'Confidence reflects how directly the sources support the claim, not how dramatic it is. ' +
      'If you find nothing credible, return an empty JSON array.',
    messages: [{ role: 'user', content: prompt }],
  })

  if (response.stop_reason !== 'end_turn') {
    console.warn(`[fetch-qualitative-signals] ${category} stopped with reason ${response.stop_reason}`)
  }

  const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text')
  if (!textBlock) return []

  const parsed = extractJsonArray(textBlock.text) as Array<Partial<Signal>>
  return parsed
    .filter((s): s is Signal => !!s.claim && !!s.confidence && Array.isArray(s.source_urls))
    .map(s => ({ ...s, category }))
}

async function run(): Promise<void> {
  const db = sql()
  for (const { key, prompt } of CATEGORIES) {
    const signals = await researchCategory(key, prompt)
    for (const signal of signals) {
      await db`
        insert into qualitative_signals (category, claim, confidence, source_urls, raw_response)
        values (${signal.category}, ${signal.claim}, ${signal.confidence}, ${signal.source_urls}, ${JSON.stringify(signal)})
      `
    }
  }
}

const handler = schedule('0 12 * * 1', async () => {
  await withFetchLog('qualitative_signals', run)
  return { statusCode: 200, body: 'ok' }
})

export { handler }
