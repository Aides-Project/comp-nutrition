import { test } from 'node:test'
import assert from 'node:assert/strict'
import usda from '../component/connectors/usda.json' with {type:'json'}
import view from '../component/views/usda.json' with {type:'json'}

test('USDA lookup accepts neither diary fields nor caller-controlled destinations', () => {
  assert.deepEqual(usda.connections, [{id:'usda',origin:'https://api.nal.usda.gov'}])
  assert.deepEqual(usda.operations.map(o => o.id), ['search','detail'])
  assert.deepEqual(view.dataSources, [])
  assert.deepEqual(view.actions.map(a => a.input), [
    {query:'$state.query',page:'$state.page'}, {fdcId:'$state.fdcId'}
  ])
  for (const operation of usda.operations) {
    assert.deepEqual(operation.availability, ['view'])
    assert.deepEqual(operation.effects, ['read','outbound'])
    assert.equal(operation.connection, 'usda')
    assert.deepEqual(operation.execution, {
      adapter:'host',version:1,capability:'service',action:'read',profile:{id:'usda'}
    })
    const action = view.actions.find(a => a.operation === operation.id)
    assert.ok(view.layout.some(c => c.type === 'button' && c.action === action.id))
    assert.equal(operation.input.additionalProperties, false)
    assert.deepEqual(Object.keys(operation.input.properties), Object.keys(action.input))
  }
})

test('Food lookup displays provenance, quota, measurement basis and optional nutrients', () => {
  for (const operation of usda.operations) {
    const outputs = operation.output.properties
    for (const itemsKey of ['summary','foods']) {
      const result = view.layout.find(c => c.type === 'result' && c.action === operation.id && c.itemsKey === itemsKey)
      assert.deepEqual(result.fields, Object.keys(outputs[itemsKey].items.properties))
      assert.equal(outputs[itemsKey].items.additionalProperties,false)
    }
    assert.deepEqual(outputs.summary.items.properties.source.enum, ['USDA FoodData Central'])
    assert.ok(outputs.summary.items.properties.status.enum.includes('rateLimited'))
    assert.ok(outputs.foods.items.required.includes('fdcId'))
    if (operation.id === 'detail') {
      const item = outputs.foods.items
      assert.ok(item.required.includes('basis'))
      assert.deepEqual(item.properties.basis.enum, ['100 g','100 mL','—'])
      for (const k of ['kcal','protein','fat','carbs']) {
        assert.equal(item.properties[k].minimum,0)
        assert.equal(item.required.includes(k),false)
      }
    }
  }
})
