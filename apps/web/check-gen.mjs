import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
for (const line of fs.readFileSync('.env.local','utf8').split('\n')) { const m=line.match(/^([A-Z0-9_]+)=(.*)$/); if(m) process.env[m[1]]=m[2].trim() }
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth:{persistSession:false} })
const { data: p } = await admin.from('projects').select('id,status,progress,current_phase,error,user_id').eq('id','G6XnZ-6KYdrh').maybeSingle()
console.log('PROJECT:', JSON.stringify(p))
const { data: prof } = await admin.from('profiles').select('credits').eq('email','demo@zlevel.app').maybeSingle()
console.log('demo credits now:', prof?.credits, '(was 500; generate costs 3)')
const { data: tx } = await admin.from('credit_transactions').select('amount,action').order('created_at',{ascending:false}).limit(3)
console.log('recent credit tx:', JSON.stringify(tx))
