// A correction or a repeat uses the original snapshot even after pantry edits.
function main(input, sdk) {
  const {id, revision, quantity, unit, people, mode} = input
  const meal = input.meal.trim()
  if (!meal || !(quantity > 0 && quantity <= 100000) || !Number.isInteger(people) || people < 1 || people > 1000)
    throw Error('Check meal, amount and people')
  const prior = mode === 'edit' || mode === 'repeat'
  if (!prior && mode !== 'new') throw Error('Invalid meal action')
  const page = sdk.storage.query(prior ? 'meals' : 'pantry', {revision, ids:[input.item]})
  const item = page.items[0]
  if (!item || item.id !== input.item || page.total !== 1 || page.partial || page.revision !== revision ||
      (prior && input.version !== item.version) || ((id === item.id) !== (mode === 'edit'))) throw Error('Reload the selection')
  const {name, source} = item
  const basis = prior ? item.basis : item.grams
  const servings = item.servings
  const weight = quantity * (unit === 'batch' ? basis : unit === 'serving' ? basis/servings : unit === 'g' ? 1 : NaN)
  const grams = weight / people
  if (!(grams > 0 && grams <= 100000)) throw Error('Check grams')
  const date = input.date || sdk.context.today
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date)
    throw Error('Check date')
  const time = input.time.trim()
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Check time')
  const timeZone = mode === 'edit' ? item.timeZone : sdk.context.timeZone
  const row = {id, name, date, time, timeZone, meal, basis, servings, quantity, unit, people, grams,
    source:prior ? source : item.label+' · v'+item.version+' · '+source}
  if (mode === 'edit') row.version = item.version
  for (const key of ['kcal','protein','fat','carbs']) {
    const raw = prior ? item['base'+key] : item[key]
    row['base'+key] = raw
    if (raw === '?') row[key] = '?'
    else {
      const value = Number(raw) * grams / basis
      if (!raw || !Number.isFinite(value) || value < 0 || value > 1e8) throw Error('Check serving size')
      row[key] = String(Number(value.toPrecision(12)))
    }
  }
  const output = mode === 'new' ? 'records' : mode === 'edit' ? 'edits' : 'copies'
  return {revision, [output]:[row], weight, perServing:basis/servings}
}
