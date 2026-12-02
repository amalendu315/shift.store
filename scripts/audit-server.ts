// Isolated production-mode benchmark; never uses live customers, payments or email.
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
process.env.NODE_ENV='production';
process.env.DATA_DIR=mkdtempSync(path.join(tmpdir(),'shift-audit-'));
process.env.PORT='3003';
process.env.HOST='127.0.0.1';
process.env.ADMIN_EMAIL='audit@example.test';
process.env.ADMIN_DEFAULT_PASSWORD='isolated-audit-password';
process.env.CASHFREE_APP_ID='';
process.env.CASHFREE_SECRET_KEY='';
process.env.SMTP_HOST='';
await import('../server.ts');
const {db,getSettings}=await import('../backend/db.ts');
db.prepare('UPDATE settings SET value=? WHERE id=1').run(JSON.stringify({...getSettings(),name:'Shift.Store',siteUrl:'http://localhost:3003',seoIndexingEnabled:true}));
for (const [i,name] of ['vases','lamp','plants','art','festive','aroma'].entries()) db.prepare('INSERT INTO products(id,slug,name,description,category,price,stock,image,published,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('audit-'+i,'audit-'+name,'Preview '+name,'Benchmark fixture product','Home Décor',129900,10,'/images/'+name+'.jpg',1,new Date().toISOString());
