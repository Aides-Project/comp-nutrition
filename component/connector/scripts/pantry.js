// Normalize once at the declared weight. Never count parallel energy units twice.
function measure(raw, mass) {
  const text = raw.trim()
  if (!text) return null
  const m = /^(\d+(?:[.,]\d{1,8})?)\s*(mg|g)?$/i.exec(text)
  if (!m || (!mass && m[2])) throw Error('Check nutrient units')
  const value = Number(m[1].replace(',', '.')) / (m[2]?.toLowerCase() === 'mg' ? 1000 : 1)
  if (value > 1e8) throw Error('Check nutrient range')
  return value
}

function main(input, sdk) {
  const {id, version, revision, grams, servings} = input
  const code = input.code.trim(), name = input.name.trim()
  if (!name || !/^[\p{L}\p{N}_-]{1,24}$/u.test(code) || !(grams > 0 && grams <= 100000) ||
      !Number.isInteger(servings) || servings < 1 || servings > 1000) throw Error('Check food, weight and portions')
  const read = args => {
    const page = sdk.storage.query('pantry', {revision, ...args})
    if (page.revision !== revision || page.partial || page.total !== page.items.length) throw Error('Reload pantry')
    return page.items
  }
  const [current] = read({ids:[id]})
  if (current?.version !== version) throw Error('Food changed')
  const nutrients = ['kcal','protein','fat','carbs']
  const ingredients = input.ingredients.trim()
  let values, source
  if (ingredients) {
    if (['fdcId','published','dataType','energy','kilojoules','proteinRaw','fatRaw','carbsRaw'].some(k=>input[k].trim()))
      throw Error('Use ingredient totals for recipes')
    const lines = ingredients.split(/\r?\n/).map(line=>line.trim().split(/\s+/))
    if (lines.length > 16 || new Set(lines.map(line=>line[0])).size !== lines.length) throw Error('Combine repeated ingredients')
    const index = read({limit:500, fields:['code','id']})
    const ids = lines.map(([key])=>index.find(item=>item.code === key)?.id)
    if (ids.includes(undefined)) throw Error('Unknown food code')
    const rows = read({ids})
    const parts = lines.map(line=>{
      const [key, amount] = line
      const food = rows.find(item=>item.code === key)
      const weight = measure(amount || '', true)
      if (line.length !== 2 || !weight || weight > 100000 || !food || food.id === id || food.ingredients)
        throw Error('Use one saved food code and gram weight per line')
      return {food, weight}
    })
    values = nutrients.map(field=>parts.some(({food})=>food[field] === '?') ? null :
      parts.reduce((sum,{food,weight})=>sum + Number(food[field]) * weight / food.grams,0))
    source = parts.map(({food,weight})=>
      food.code+' · '+food.name+' · '+weight+' g · v'+food.version+' · '+food.source+
      ' · '+food.grams+' g → '+nutrients.map(n=>food[n]).join(' / ')).join('\n')
  } else {
    const {fdcId, dataType, published} = input
    if (fdcId || dataType || published) {
      if (!/^[1-9]\d{0,14}$/.test(fdcId) || !dataType.trim() || !/^\d{4}-\d\d-\d\d$/.test(published) ||
          new Date(published+'T00:00:00Z').toISOString().slice(0,10) !== published)
        throw Error('Check FDC ID, type and date')
      source = 'USDA FoodData Central · FDC '+fdcId+' · '+dataType+' · '+published
    } else source = '✎ '+sdk.context.today
    const kcal = measure(input.energy,false), kj = measure(input.kilojoules,false)
    values = [kcal ?? (kj === null ? null : kj/4.184), ...['proteinRaw','fatRaw','carbsRaw'].map(k=>measure(input[k],true))]
    if (values.slice(1).some(v=>v !== null && v > grams)) throw Error('Check label basis')
  }
  const row = {id, code, name, grams, servings, ingredients, source, label:code+' · '+name}
  if (version !== undefined) row.version = version
  for (const key of ['fdcId','dataType','published','energy','kilojoules','proteinRaw','fatRaw','carbsRaw']) row[key] = input[key]
  nutrients.forEach((key,i)=>{
    const value = values[i]
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 1e8)) throw Error('Check amounts')
    row[key] = value === null ? '?' : String(Number(value.toPrecision(12)))
  })
  return {revision, [version === undefined ? "records" : "edits"]:[row], portionGrams:grams/servings}
}
