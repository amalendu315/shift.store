import {db,dataDir,getSettings} from '../backend/db.ts';
import {mkdirSync,copyFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {cleanDescription,descriptionText} from '../backend/descriptions.ts';
const slug='sample-ceramic-vase-guide';
const existing=db.prepare('SELECT id FROM products WHERE slug=?').get(slug);
if(!existing){
 const uploads=path.join(dataDir,'uploads');mkdirSync(uploads,{recursive:true});
 const filename=randomUUID()+'.jpg';copyFileSync('public/images/vases.jpg',path.join(uploads,filename));
 const html=cleanDescription(`<h2>Sample product: a well-written listing</h2><p><strong>This is a learning example, not an item for sale.</strong> The photography and specifications below demonstrate how to build a complete product page. Replace them with verified details and your own photos before selling.</p><h3>About this item</h3><ul><li><strong>Describe the material:</strong> explain what the actual product is made from.</li><li><strong>Explain the use:</strong> tell shoppers where and how they can use it.</li><li><strong>Be precise:</strong> include dimensions, included items and care instructions.</li></ul><h3>Example specifications — replace before publishing for sale</h3><table><tbody><tr><th>Detail</th><th>Example value</th></tr><tr><td>Material</td><td>Ceramic — verify with your supplier</td></tr><tr><td>Dimensions</td><td>Enter measured height × width × depth</td></tr><tr><td>Package contents</td><td>Enter the exact number of pieces</td></tr><tr><td>Care</td><td>Enter manufacturer-approved care instructions</td></tr></tbody></table><p><span style="font-family:Georgia;color:#315647">Tip: paste an Excel specification table here, or a formatted Word description, then review it on mobile.</span></p><h3>Before making a real product live</h3><ol><li>Add your product name, clear photographs and accurate description.</li><li>Set price, stock, delivery information and return terms.</li><li>Write a concise SEO title and description.</li><li>Turn off “Sample only” only when the item is ready to sell.</li></ol>`);
 db.prepare('INSERT INTO products (id,slug,name,description,description_html,category,price,stock,image,images,published,featured,created_at,is_sample,seo_title,seo_description) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),slug,'Sample · Ceramic vase listing guide',descriptionText(html),html,'Home Décor',129900,0,'/uploads/'+filename,JSON.stringify(['/uploads/'+filename]),1,0,new Date().toISOString(),1,'Sample product listing guide | Shift.Store','A clearly labelled example showing formatted product information, a specification table and product SEO fields. Not for sale.');
}
const settings=getSettings();settings.name='Shift.Store';
db.prepare('UPDATE settings SET value=? WHERE id=1').run(JSON.stringify(settings));
console.log('Sample product ready: /products/'+slug+' (purchasing and indexing disabled). Business name: Shift.Store.');
