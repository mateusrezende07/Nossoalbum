# Nosso Álbum

Um mapa interativo das memórias e viagens da família.

## Primeira versão
- Mapa interativo com Leaflet e OpenStreetMap.
- Cadastro de lugares com coordenadas escolhidas no mapa.
- Marcadores com quatro avatares provisórios.
- Página/visualização de álbum com fotos em slides e legendas.
- Busca e lista de lugares.

## Como visualizar
Abra `index.html` em um servidor estático (por exemplo, GitHub Pages ou Vercel).

## Importante sobre esta versão
Este primeiro protótipo salva os registros no `localStorage` do navegador. Isso significa que os dados ainda não são compartilhados entre familiares ou dispositivos. As fotos ficam armazenadas localmente no navegador e podem consumir bastante espaço. A próxima etapa é conectar um banco de dados e armazenamento de imagens (por exemplo, Supabase Storage), além de configurar os quatro nomes/avatares da família.

O mapa usa Leaflet e os tiles do OpenStreetMap.
