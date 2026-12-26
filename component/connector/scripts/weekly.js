// The host supplies a local day. UTC is only a grid for date arithmetic.
function main(input, sdk) {
  const through = input.through || sdk.context.today
  const day = new Date(through+'T00:00:00Z')
  const shift = delta=>new Date(day.getTime()+delta*86400000).toISOString().slice(0,10)
  if (!/^\d{4}-\d\d-\d\d$/.test(through) || shift(0) !== through || shift(-13) < '0001-01-01') throw Error('Check date')
  const keys = ['kcal','protein','fat','carbs']
  const from = shift(-6), previousFrom = shift(-13)
  const where = [{field:'date',op:'gte',value:previousFrom},{field:'date',op:'lte',value:through}]
  const page = sdk.storage.query('meals', {where,sort:'date',fields:['date','meal','name','grams',...keys],limit:500})
  if (page.partial || page.items.length !== page.total || !Number.isSafeInteger(page.revision)) throw Error('Incomplete diary')
  const items = page.items
  function total(rows, field) {
    if (!rows.length || rows.some(row=>row[field] === '?')) return null
    return rows.reduce((sum,row)=>{
      const value = Number(row[field])
      if (!row[field] || !Number.isFinite(value) || value < 0) throw Error('Invalid nutrient')
      return sum + value
    },0)
  }
  function describe(rows) {
    const totals = {count:rows.length, days:new Set(rows.map(r=>r.date)).size}
    for (const field of keys) {
      const value = total(rows,field)
      totals[field] = value === null ? '?' : String(Number(value.toPrecision(12)))
    }
    return totals
  }
  const now = items.filter(r=>r.date >= from), prior = items.filter(r=>r.date < from)
  const current = describe(now), previous = describe(prior)
  const delta = {}
  for (const field of keys) {
    delta[field] = current.days === 7 && previous.days === 7 && current[field] !== '?' && previous[field] !== '?' ?
      String(Number((Number(current[field])-Number(previous[field])).toPrecision(12))) : '?'
  }
  const days = Array.from({length:7},(_,i)=>{
    const date = shift(i-6)
    return {date,...describe(now.filter(r=>r.date === date))}
  })
  const offset = input.offset || 0
  if (input.revision !== undefined && input.revision !== page.revision || offset > 0 && input.revision === undefined)
    throw Error('Diary changed, restart the review')
  // Return recent concrete examples alongside totals. A continuation needs a fresh approval.
  const entries = items.slice().reverse().slice(offset,offset+4)
  return {from,through,previousFrom,timeZone:sdk.context.timeZone,revision:page.revision,items:days,current,previous,
    delta,entries,offset,total:items.length,more:offset+entries.length<items.length}
}
