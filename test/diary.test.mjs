import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const scripts = Object.fromEntries(['pantry','portion','weekly','today'].map(key=>[
  key,runInNewContext(readFileSync(new URL('../component/connector/scripts/'+key+'.js',import.meta.url),'utf8')+'\nmain')
]))
const context = {today:'2026-12-26',timeZone:'Australia/Melbourne'}
function host(pantry=[],meals=[],overrides={}) {
  return {context, storage:{query(op, q) {
    let items = {pantry,meals}[op]
    assert.ok(items)
    if (q.ids) items = items.filter(row=>q.ids.includes(row.id))
    if (q.filter) items = items.filter(row=>row.date===q.filter.date)
    if (q.where) items = items.filter(r=>r.date >= q.where[0].value && r.date <= q.where[1].value)
    if (q.sort) items = items.toSorted((a,b)=>a.date.localeCompare(b.date))
    if (q.fields) items = items.map(r=>Object.fromEntries(q.fields.map(k=>[k,r[k]])))
    return {revision:4,items,total:items.length,partial:false,...overrides}
  }}}
}
const food = {id:'a',code:'oats',name:'Oats',revision:4,grams:100,servings:1,ingredients:'',
  fdcId:'123',dataType:'Foundation',published:'2026-10-01',energy:'200',kilojoules:'836.8',proteinRaw:'7500 mg',fatRaw:'0',carbsRaw:''}
const oats = {...scripts.pantry(food, host()).records[0],version:1}
const recipe = {...food, id:'b',code:'pair',name:'Lunch',ingredients:'oats 150',grams:150,servings:2,
  fdcId:'',dataType:'',published:'',energy:'',kilojoules:'',proteinRaw:'',fatRaw:'',carbsRaw:''}
const pair = {...scripts.pantry(recipe,host([oats])).records[0],version:1}
const lunch = {mode:'new',id:'c',item:'b',revision:4,date:'2026-12-26',meal:'Lunch',time:'12:00',quantity:1,unit:'batch',people:2}
const portion = scripts.portion(lunch,host([pair]))
const row = {...portion.records[0],version:1}

test('Energy precedence, mg, unknown, explicit zero and USDA provenance',()=>{
  assert.equal(oats.kcal,'200')
  assert.equal(oats.protein,'7.5')
  assert.equal(oats.fat,'0')
  assert.equal(oats.carbs,'?')
  assert.match(oats.source,/FDC 123.*Foundation.*2026-10-01/)
  assert.equal(scripts.pantry({...food,energy:''},host()).records[0].kcal,'200')
  assert.equal(scripts.pantry({...food,energy:'',kilojoules:''},host()).records[0].kcal,'?')
})
test('Two-person recipe preview and fractional portions',()=>{
  assert.equal(pair.kcal,'300')
  assert.equal(portion.weight,150)
  assert.equal(row.grams,75)
  assert.equal(row.kcal,'150')
  assert.equal(row.carbs,'?')
  assert.equal(row.protein,'5.625')
  assert.match(row.source,/FDC 123/)
  for (const [unit,quantity,kcal] of [['batch',0.5,150],['serving',0.5,75],['g',150,300]]) {
    assert.equal(scripts.portion({...lunch,unit,quantity,people:1},host([pair])).records[0].kcal,String(kcal))
  }
})
test('Explicit final cooked weight and multiple ingredients',()=>{
  const tofu={...oats,id:'tofu',code:'豆腐',kcal:'50'}
  const result=scripts.pantry({...recipe,ingredients:'oats 150\n豆腐 100',grams:200},host([oats,tofu]))
  assert.equal(result.portionGrams,100)
  assert.equal(result.records[0].kcal,'350')
})
test('Missing weights, volume, duplicate lines, invalid dates, stale versions and partial reads fail closed',()=>{
  for (const change of [{grams:0},{published:'2026-02-30'},{dataType:''},{energy:'-50'},{proteinRaw:'1 cup'}])
    assert.throws(()=>scripts.pantry({...food,...change},host()))
  for (const ingredients of ['oats 1cup','oats 100 mL','oats','oats 100\noats 20','a 1','pair 10'])
    assert.throws(()=>scripts.pantry({...recipe,ingredients},host([oats])))
  assert.throws(()=>scripts.pantry({...food,version:2},host([oats])))
  assert.throws(()=>scripts.portion({...lunch,unit:'ml'},host([pair])))
  assert.throws(()=>scripts.portion({...lunch,people:0},host([pair])))
  assert.throws(()=>scripts.portion(lunch,host([pair],[],{revision:5})))
  assert.throws(()=>scripts.today({},host([],[],{partial:true})))
  assert.throws(()=>scripts.weekly({},host([],[],{partial:true})))
  assert.throws(()=>scripts.weekly({}, {context,storage:{query(){throw Error('revoked')}}}), /revoked/)
})
test('Editing or repeating after a pantry change scales only the original snapshot',()=>{
  const old = host([{...pair,kcal:'600'}],[row])
  const edit = {...lunch,mode:'edit',version:1,item:'c',people:1}
  const updated = scripts.portion(edit,old).records[0]
  assert.equal(updated.kcal,'300')
  assert.equal(updated.version,1)
  const copy = scripts.portion({...edit,mode:'repeat',id:'d'},old).records[0]
  assert.equal(copy.version,undefined)
  assert.equal(copy.source,row.source)
  assert.throws(()=>scripts.portion({...edit,version:2},old))
  assert.throws(()=>scripts.portion(edit,host()))
})
test('Civil midnight, correction and removal affect the selected date only',()=>{
  const last = {...row,id:'d',time:'23:59',date:'2026-12-25'}
  const first = {...row,time:'00:00'}
  const widget = scripts.today({},host([],[first,last]))
  assert.equal(widget.kcal,'150')
  assert.equal(widget.carbs,'?')
  assert.equal(widget.count,1)
  assert.equal(widget.name,undefined)
  assert.equal(scripts.today({},host([],[last])).kcal,'?')
  const week=scripts.weekly({},host([],[first,last]))
  assert.equal(week.items[5].count,1)
  assert.equal(week.items[6].count,1)
  assert.equal(week.delta.kcal,'?')
  assert.equal(week.items[0].kcal,'?')
})
test('Weekly evidence and deltas derive from complete snapshots, paging binds revision',()=>{
  const meals=Array.from({length:14},(_,i)=>({...row,id:String(i),date:'2026-12-'+(13+i),kcal:i<7?'150':'200'}))
  const report = scripts.weekly({},host([],meals))
  assert.equal(report.delta.kcal,'350')
  assert.equal(report.delta.carbs,'?')
  assert.equal(report.current.kcal,'1400')
  assert.equal(report.entries.length,4)
  assert.ok(report.more)
  assert.equal(report.entries[0].date,context.today)
  assert.ok(Buffer.byteLength(JSON.stringify(report))<8192)
  assert.throws(()=>scripts.weekly({offset:4},host([],meals)))
  assert.throws(()=>scripts.weekly({offset:4,revision:3},host([],meals)))
  assert.equal(scripts.weekly({offset:4,revision:4},host([],meals)).entries[0].date,'2026-12-22')
})
