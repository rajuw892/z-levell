import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
for (const line of fs.readFileSync('.env.local','utf8').split('\n')) { const m=line.match(/^([A-Z0-9_]+)=(.*)$/); if(m) process.env[m[1]]=m[2].trim() }
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY)
console.log('supabase url:', url)
const { data: users, error: ue } = await admin.auth.admin.listUsers({ page:1, perPage: 50 })
console.log('USERS:', users?.users?.length ?? 'ERR', ue?.message||'')
for (const u of (users?.users||[]).slice(0,8)) console.log('  -', u.email, '| confirmed:', !!u.email_confirmed_at, '| id:', u.id.slice(0,8))
const { data: profs, error: pe } = await admin.from('profiles').select('id,credits').limit(8)
console.log('PROFILES:', pe ? 'ERROR: '+pe.message : JSON.stringify(profs))
