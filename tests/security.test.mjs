import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,signSession,verifySession,seat,email,positive,getCookie} from '../lib/security.mjs';
const secret='test-secret-'.repeat(4);
test('parole ir hešota, nevis atklāta',async()=>{const a=await hashPassword('Testing123'),b=await hashPassword('Testing123');assert.notEqual(a,b);assert.ok(!a.includes('Testing123'));assert.ok(await verifyPassword('Testing123',a));assert.equal(await verifyPassword('wrong',a),false);});
test('sesijas paraksts, viltojums, termiņš',()=>{const t=signSession(7,secret,1000);assert.equal(verifySession(t,secret,1000),7);assert.equal(verifySession(t+'x',secret,1000),null);assert.equal(verifySession(t,secret+'x',1000),null);assert.equal(verifySession(t,secret,1000+8*3600*1000),null);});
test('sēdvieta un nederīgas vērtības',()=>{assert.equal(seat('12a'),'12A');for(const v of ['0A','12Z','abc',''])assert.throws(()=>seat(v));});
test('e-pasts un ID',()=>{assert.equal(email(' TEST@Example.com '),'test@example.com');assert.throws(()=>email('wrong'));assert.equal(positive('12'),12);for(const v of ['-1','1.5','0','1e3','9999999999'])assert.throws(()=>positive(v));});
test('cookie nolasīšana',()=>{assert.equal(getCookie('a=1; airport_session=abc; b=2'),'abc');assert.equal(getCookie('a=1'),undefined);});
