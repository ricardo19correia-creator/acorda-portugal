const assert=require('node:assert/strict')
const contacts=require('../lib/call-contacts.json'),cast=require('../lib/presenter-cast.json')
const key=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const names=new Set(contacts.map(c=>key(c.name))),portraits=new Set(contacts.map(c=>key(c.portrait.split('/').pop().replace(/\.[^.]+$/,''))))
const entries=Object.values(cast)
assert.equal(entries.length,18)
assert.equal(new Set(entries.map(c=>key(c.name))).size,entries.length)
for(const person of entries){assert(!names.has(key(person.name)),person.name+' is a call contact');assert(!portraits.has(key(person.portrait)),person.name+' reuses a call asset');assert(person.photoUrl.startsWith('https://upload.wikimedia.org/wikipedia/commons/'));assert(person.photoSource.startsWith('https://commons.wikimedia.org/wiki/File:'))}
console.log('Verified: 18 unique category hosts, '+contacts.length+' exclusive telephone contacts, zero shared names or portrait keys.')
