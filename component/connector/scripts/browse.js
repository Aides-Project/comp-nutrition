// A typed date selects meals on that civil day. Other terms search the display name.
// A trailing #N selects an explicit page without sharing state with the caller.
function main(input, sdk) {
  const pantry = input.section === 'pantry'
  const parts = /^(.*?)(?:#([1-9]\d{0,4}))?$/.exec(input.search.trim())
  if (!parts) throw Error('Check search')
  const term = parts[1].trim(), page = Number(parts[2] || 1), limit = 24
  const query = {offset:(page-1)*limit,limit,sort:pantry?'label':'date',descending:!pantry}
  if (term) {
    if (!pantry && /^\d{4}-\d\d-\d\d$/.test(term)) query.filter = {date:term}
    else query.where = [{field:pantry?'label':'name',op:'contains',value:term}]
  }
  const {items,revision,total} = sdk.storage.query(input.section,query)
  return {items,revision,total,page,pages:Math.max(1,Math.ceil(total/limit))}
}
