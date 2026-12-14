import { runBot, type OrderInput } from './vendor/makefun-bot.ts'

const SOL = 1_000_000_000n
const minimum = SOL / 100n
const breadthTarget = 28
const launch = { stake: 220_000_000n, take: 115, stop: 90, hold: 400 }
const distributed = { ...launch, stake: 50_000_000n }
const scout = { stake: minimum, take: 110, stop: 93, hold: 8 }

type Plan = typeof launch
type Flow = { buyers: Set<string>, largest: bigint }
type Trade = { plan: Plan, opened: number, exiting: boolean }

const trades = new Map<string, Trade>()
let entries = 0

function select(flow: Flow, reserve: bigint): Plan | null {
  if (reserve >= 21n * SOL && flow.largest <= 8n * SOL) return launch
  if (reserve >= 5n * SOL && flow.largest <= 2n * SOL) return distributed
  if (entries < breadthTarget && reserve >= 3n * SOL && flow.buyers.size >= 1) return scout
  return null
}

await runBot({
  onBatch(state, batch) {
    const flows = new Map<string, Flow>()
    for (const event of batch.events) {
      const mint = event.mint
      if (event.event !== 'TradeEvent' || !event.is_buy) continue
      const curve = state.curves.get(mint)
      if (!curve || curve.complete || curve.created_slot !== batch.slot || trades.has(mint)) continue
      const flow = flows.get(mint) ?? { buyers: new Set<string>(), largest: 0n }
      const amount = BigInt(event.sol_amount)
      if (event.user !== event.creator) flow.buyers.add(event.user)
      if (amount > flow.largest) flow.largest = amount
      flows.set(mint, flow)
    }

    for (const fill of batch.fills) {
      if (fill.side !== 'buy' || fill.status !== 'filled') continue
      const trade = trades.get(fill.mint)
      if (trade) {
        trade.opened = fill.slot
        entries++
      }
    }

    const pending = new Set<string>()
    for (const item of state.pending.values()) pending.add(item.order.mint)
    const marks = new Map(batch.marks.map(mark => [mark.mint, mark]))
    const orders: OrderInput[] = []
    const { caps } = state.hello
    const fee = state.txFeeLamports()
    let free = state.freeCashLamports()
    for (const [mint, position] of state.positions) {
      if (orders.length >= caps.max_orders_per_batch || free < fee) break
      const trade = trades.get(mint)
      const mark = marks.get(mint) ?? state.curves.get(mint)
      if (!trade || !mark || pending.has(mint) || state.curves.get(mint)?.complete) continue
      const tokens = position.token_amount
      const gross = tokens * BigInt(mark.virtual_quote_reserves) / (tokens + BigInt(mark.virtual_token_reserves))
      const net = gross * 9875n / 10000n - fee
      const cost = position.cost_lamports + fee
      const { take, stop, hold } = trade.plan
      if (net * 100n >= cost * BigInt(take) || net * 100n <= cost * BigInt(stop) || batch.slot - trade.opened >= hold) {
        trade.exiting = true
      }
      if (!trade.exiting) continue
      orders.push({ side: 'sell', mint, token_amount: tokens, max_slippage_bps: 10_000 })
      free -= fee
    }

    let available = caps.max_open_positions - state.committedPositionCount()
    const choices: {mint: string, plan: Plan}[] = []
    for (const [mint, flow] of flows) {
      const plan = select(flow, state.curves.get(mint)!.real_quote_reserves)
      if (plan) choices.push({mint, plan})
    }
    choices.sort((left, right) => Number(right.plan.stake - left.plan.stake))
    for (const {mint, plan} of choices) {
      if (available <= 0 || orders.length >= caps.max_orders_per_batch) break
      const cap = state.maxBuyLamports(mint)
      const amount = cap < plan.stake ? cap : plan.stake
      if (amount < minimum || free < amount + 2n * fee) continue
      orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: 10_000 })
      trades.set(mint, { plan, opened: batch.slot, exiting: false })
      free -= amount + fee
      available--
    }
    return orders
  },
})
