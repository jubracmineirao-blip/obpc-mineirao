import test from 'node:test'
import assert from 'node:assert/strict'
import { greeting, dayGreeting } from '../src/lib/profile.ts'

test('saudações usam gênero informado e o primeiro nome', () => {
  assert.equal(greeting('  João da Silva','male'),'Seja bem-vindo, João!')
  assert.equal(greeting('Maria Souza','female'),'Seja bem-vinda, Maria!')
  assert.equal(greeting('Mariana','other'),'Boas-vindas, Mariana!')
  assert.equal(greeting('Pedro','undisclosed'),'Boas-vindas, Pedro!')
  assert.equal(greeting('Ana',null),'Boas-vindas, Ana!')
  assert.equal(greeting(' '),'Boas-vindas à nossa igreja!')
})

test('saudação por horário usa o fuso de Sorocaba', () => {
  assert.equal(dayGreeting(new Date('2026-12-17T12:00:00Z')),'Bom dia')
  assert.equal(dayGreeting(new Date('2026-12-17T15:00:00Z')),'Boa tarde')
  assert.equal(dayGreeting(new Date('2026-12-18T00:00:00Z')),'Boa noite')
})
