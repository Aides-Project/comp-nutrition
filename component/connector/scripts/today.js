function main(input, sdk) {
  const date = sdk.context.today
  const keys = ['kcal','protein','fat','carbs']
  const page = sdk.storage.query('meals',{filter:{date},fields:keys,limit:500})
  if (page.partial || page.items.length !== page.total) throw Error('Incomplete diary')
  const result = {date, count:page.total, timeZone:sdk.context.timeZone}
  for (const key of keys) {
    const values = page.items.map(row=>row[key])
    if (!values.length || values.includes('?')) result[key] = '?'
    else {
      if (values.some(v=>!v || !Number.isFinite(Number(v)) || Number(v)<0)) throw Error('Invalid nutrient')
      result[key] = String(Number(values.reduce((sum,v)=>sum+Number(v),0).toPrecision(12)))
    }
  }
  return result
}
