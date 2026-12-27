import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {runInNewContext} from 'node:vm'
import diary from '../component/connectors/diary.json' with {type:'json'}
import meals from '../component/views/diary.json' with {type:'json'}
import pantry from '../component/views/pantry.json' with {type:'json'}
import widget from '../component/widgets/today.json' with {type:'json'}
import en from '../component/locales/en.json' with {type:'json'}
import zh from '../component/locales/zh-Hans.json' with {type:'json'}

const context = {today:'2026-12-26',timeZone:'America/New_York'}
const op = id=>diary.operations.find(o=>o.id===id)
const page = rows=>({items:rows,revision:4,total:rows.length,partial:false})
const action = (view,id)=>view.actions.find(a=>a.id===id)
function resolve(template, paths) {
  if (typeof template === 'string' && template.startsWith('$')) {
    const value = template.slice(1).split('.').reduce((r,k)=>r?.[k],paths)
    assert.notEqual(value,undefined,template)
    return value
  }
  if (typeof template === 'object') return Object.fromEntries(Object.entries(template).map(([k,v])=>[k,resolve(v,paths)]))
  return template
}
function run(id,input,answers) {
  const {script,reads}=op(id).execution
  const source=readFileSync(new URL('../component/'+script,import.meta.url),'utf8')
  const calls=[]
  const query=(id,input)=>{calls.push({id,input});return answers[calls.length-1]}
  const result=runInNewContext(source+'\nmain')(input,{context,storage:{query}})
  assert.equal(calls.length,answers.length)
  for (const call of calls) assert.ok(reads.includes(call.id))
  if (process.env.AIDES_COMPONENT_RUNNER) {
    const frames=[{source,context,input},...answers].map(frame=>JSON.stringify(frame)).join('\n')+'\n'
    const child=spawnSync(process.env.AIDES_COMPONENT_RUNNER,[],{input:frames,encoding:'utf8'})
    assert.equal(child.status,0,id)
    const lines=child.stdout.trimEnd().split('\n')
    assert.equal(lines.length,calls.length+1)
    const final=lines.pop()
    assert.ok(final.startsWith('='))
    assert.deepEqual(JSON.parse(final.slice(1)),JSON.parse(JSON.stringify(result)))
    for(const [i,line] of lines.entries()){
      assert.ok(line.startsWith('?'))
      assert.deepEqual(JSON.parse(line.slice(1)),JSON.parse(JSON.stringify(calls[i])))
    }
  }
  return result
}

test('Native bindings carry each reviewed snapshot into only its matching write',()=>{
  const data={pantry:page([]),meals:page([])}
  const newFood=resolve(action(pantry,'new').input,{data,state:{...pantry.state,code:'rice',name:'Rice',energy:'200'},new:{id:'a'}})
  const result=run('prepare',newFood,[page([])])
  const save=resolve(action(pantry,'save-new').input,{result})
  assert.equal(save.revision,4)
  assert.throws(()=>resolve(action(pantry,'save-edit').input,{result}))
  const food={...save.records[0],version:1}
  const recipe=resolve(action(pantry,'new').input,{data,state:{...pantry.state,code:'pair',name:'Rice for two',grams:150,servings:2,ingredients:'rice 150'},new:{id:'b'}})
  const batch=run('prepare',recipe,[page([]),page([{id:'a',code:'rice'}]),page([food])])
  const selection={...batch.records[0],version:1}
  const preview=resolve(action(meals,'new').input,{data,state:{...meals.state,item:'b',meal:'Lunch'},new:{id:'c'}})
  const share=run('portion',preview,[page([selection])])
  const write=resolve(action(meals,'save-new').input,{result:share})
  assert.equal(write.records[0].kcal,'150')
  assert.equal(write.records[0].date,context.today)
  const row={...write.records[0],version:1}
  for(const kind of ['edit','repeat']) {
    const state={...meals.state,'edit-date':'2026-12-25','edit-meal':'Dinner'}
    const input=resolve(action(meals,kind).input,{state,data,row,new:{id:'d'}})
    const output=run('portion',input,[page([row])])
    const approved=resolve(action(meals,'save-'+kind).input,{result:output})
    assert.equal(approved.records[0].id,kind==='edit'?'c':'d')
    assert.throws(()=>resolve(action(meals,'save-new').input,{result:output}))
  }
  assert.deepEqual(resolve(action(meals,'delete-meal').input,{row,data}),{id:'c',version:1,revision:4})
  assert.equal(run('today',{},[page([row])]).kcal,'150')
  const projected={date:row.date,meal:row.meal,name:row.name,grams:75,kcal:'150',protein:'?',fat:'?',carbs:'?'}
  assert.equal(run('weekly',{},[page([projected])]).current.kcal,'150')
  assert.equal(run('browse',{search:'2026-12-26 #2',section:'meals'},[page([])]).page,2)
})

test('Consumers use only approved local routes and preserve bilingual controls',()=>{
  assert.deepEqual(Object.keys(en).sort(),Object.keys(zh).sort())
  assert.equal(widget.target,'diary')
  assert.deepEqual(diary.operations.filter(o=>o.availability.includes('widget')).map(o=>o.id),['today'])
  assert.deepEqual(diary.operations.filter(o=>o.availability.includes('agent')).map(o=>o.id),['weekly'])
  assert.deepEqual(op('weekly').execution.reads,['meals'])
  for (const o of diary.operations) {
    assert.ok(!o.effects.includes('outbound'))
    assert.ok(!o.execution.proposes)
    if(!o.effects.includes('read')) assert.deepEqual(o.availability,['view'])
  }
  for(const view of [pantry,meals,widget]){
    for(const src of view.dataSources) assert.deepEqual(op(src.operation).effects,['read'])
    for(const match of JSON.stringify(view).matchAll(/@l10n:([^"]+)/g)) {
      assert.ok(zh[match[1]])
      assert.ok(en[match[1]])
    }
    assert.equal(view.chat,undefined)
  }
})

test('Today previews show bilingual sample totals with units, independently of the diary read',()=>{
  const {version,variants,sample}=widget.widgetPresentation
  assert.equal(widget.size,'medium')
  assert.equal(version,1)
  assert.deepEqual(variants,{small:{maxRows:1},medium:{maxRows:3},large:{maxRows:6}})
  assert.deepEqual(widget.dataSources,[{id:'today',operation:'today',input:{}}])
  assert.deepEqual(op('today').execution.reads,['meals'])
  const keys=['kcal','protein','fat','carbs']
  assert.equal(sample.rows.length,keys.length)
  for(const [i,row] of sample.rows.entries()){
    const prefix='@l10n:widget.today.sample.'+keys[i]
    assert.deepEqual(row,{title:prefix+'.title',value:prefix+'.value'})
    const valueKey=row.value.slice('@l10n:'.length)
    assert.match(en[valueKey],i===0 ? /^\d+ kcal$/ : /^\d+ g$/)
    assert.match(zh[valueKey],i===0 ? /^\d+ 千卡$/ : /^\d+ 克$/)
    assert.equal(parseInt(en[valueKey],10),parseInt(zh[valueKey],10))
  }
  const empty=run('today',{},[page([])])
  for(const key of keys) assert.equal(empty[key],'?')
})
