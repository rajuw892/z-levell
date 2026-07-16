import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
for (const line of fs.readFileSync('.env.local','utf8').split('\n')) { const m=line.match(/^([A-Z0-9_]+)=(.*)$/); if(m) process.env[m[1]]=m[2].trim() }
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth:{ persistSession:false } })

console.log('── tables ──')
for (const t of ['profiles','projects','credit_transactions','jobs','rate_limits','project_versions','site_views','github_connections','webhook_events']) {
  const { error } = await admin.from(t).select('*', { count:'exact', head:true })
  console.log(`  ${t}: ${error ? 'MISSING — '+error.message : 'OK'}`)
}

console.log('── seed demo user ──')
const email='demo@zlevel.app', password='demo123456'
const { data: list } = await admin.auth.admin.listUsers()
let user = list?.users?.find(u => u.email === email)
if (!user) {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm:true })
  if (error) console.log('  createUser ERROR:', error.message)
  else { user = data.user; console.log('  created', user.id.slice(0,8)) }
} else console.log('  exists', user.id.slice(0,8), '(confirmed:', !!user.email_confirmed_at, ')')

if (user) {
  await new Promise(r=>setTimeout(r,600))
  const { data: prof, error } = await admin.from('profiles').select('id,email,credits').eq('id', user.id).single()
  console.log('  profile:', error ? 'ERR '+error.message : JSON.stringify(prof))
}
console.log('\nDEMO_LOGIN: '+email+' / '+password)
