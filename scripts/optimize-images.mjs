import sharp from 'sharp';
import {readdir} from 'node:fs/promises';
for (const file of await readdir('public/images')) {
 if (!file.endsWith('.jpg')) continue;
 for (const width of [480,960]) await sharp('public/images/'+file).resize({width,withoutEnlargement:true}).webp({quality:78}).toFile('public/images/'+file.replace('.jpg',`-${width}.webp`));
}
