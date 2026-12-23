// Dependent booking/ratings tests use the real public challenge and verification endpoints.
// This helper reads mail only inside a randomly named disposable PostgreSQL test database;
// it is neither imported by production nor configurable as a production login shortcut.
import assert from 'node:assert/strict'
import {api as publicApi} from '../server/http/api.mjs'

export async function testCode(db,email){
 const name=(await db.query('SELECT current_database() name')).rows[0].name
 assert.match(name,/^vas_test_[0-9a-f]{32}$/)
 const {rows}=await db.query("SELECT body FROM vas_app.email_outbox WHERE kind='verification' AND recipient=$1 AND body IS NOT NULL ORDER BY created_at DESC LIMIT 1",[email.trim().toLowerCase()])
 const code=rows[0]?.body?.match(/\b([0-9]{6})\b/)?.[1]
 assert.ok(code,'Expected six-digit code in isolated test outbox')
 return code
}
export async function api(req,db,local){
 const fields=await req.clone().json(),res=await publicApi(req,db,local)
 if(!res.ok||!['register','login'].includes(fields.action))return res
 const challenge=await res.clone().json()
 if(!challenge.verificationRequired)return res
 const {rows}=await db.query('SELECT email FROM vas_app.pending_registrations WHERE challenge_id=$1',[challenge.challengeId])
 if(!rows.length)return res // A duplicate registration intentionally gets an opaque response.
 const call={action:'verifyEmail',slug:fields.slug,challengeId:challenge.challengeId,code:await testCode(db,rows[0].email)}
 return publicApi(new Request(req.url,{method:'POST',headers:req.headers,body:JSON.stringify(call)}),db,local)
}
