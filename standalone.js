// Produce a portable game file that runs from disk without a server or CDN.
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(path,'utf8')
const types={wav:'audio/wav',jpg:'image/jpeg',png:'image/png',woff:'font/woff',woff2:'font/woff2'}
const embed=str=>str.replace(/\/assets\/[\w.-]+\.(png|wav|jpg|woff2?)/g,(path,ext)=>
  'data:'+types[ext]+';base64,'+readFileSync('dist'+path).toString('base64'))
const html=read('dist/index.html')
  .replace(/<script [^>]*src="([^"]+)"[^>]*><\/script>/,(_,path)=>
    '<script type="module">'+embed(read('dist'+path)).replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace(/<link rel="stylesheet" [^>]*href="([^"]+)"[^>]*>/,(_,path)=>'<style>'+embed(read('dist'+path).replace(/,url\([^)]+\.woff\)\s*format\(['"]?woff['"]?\)/gi,''))+'</style>')
if(html.includes('/assets/')||!html.includes('data:image/png;base64,'))throw new Error('Missing assets')
const licenses=read('CREDITS.txt')+'\n'+['three','@fontsource/barlow','@fontsource/barlow-condensed'].map(pkg=>pkg+'\n'+read('node_modules/'+pkg+'/LICENSE')).join('\n')
writeFileSync('Lunar Rush.html',html+'\n<!--\n'+licenses+'\n-->')
