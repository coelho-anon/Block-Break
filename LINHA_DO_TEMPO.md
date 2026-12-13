# Linha do tempo — Block Break

## 13/12/2026 — Compartilhar, menu e início do desafio
- Nova imagem de compartilhar (`share-card.js`, 1080×1920, formato vertical para Status/Stories): marca Fruit Break, medalha do resultado, placar com avatares, coroa para o vencedor, colocações no ranking e chamada para jogar. Reaproveita o desenho de blocos e frutas da abertura. Enviada em JPEG (bem mais leve que o PNG anterior).
- Menu: Ranqueado, Treino e Instalar viram três cartões iguais na mesma linha (ícone + rótulo curto), o que devolve altura ao tabuleiro no celular.
- Corrigido: clicar em Instalar trocava para o modo treino (o clique do modo valia para todos os botões do menu).
- Corrigido: o botão flutuante de instalar continuava depois de fechar o resultado / ir para o próximo desafiante.
- Início do desafio: o tabuleiro não aparece mais antes do embate (tela "Procurando desafiante…" cobre a busca) e a música do jogo só começa depois do embate. Embate ~2 s mais curto.

## 12/12/2026 — Revisão do carregamento e dos botões do menu
- Tela de abertura saiu do iframe (`fruit-break-loading 2.html`) e virou `loader.js`, tocada em canvas direto no `index.html`. Sem `postMessage`, sem três timers de segurança competindo: o jogo espera uma única Promise (`fbReady`) e, se o loader falhar, um timer de 8 s libera tudo.
- `sw.js`: a instalação não falha mais se um arquivo da lista estiver ausente; código (HTML/JS/CSS) usa rede primeiro, então atualizações chegam sem precisar subir o número do cache; pedidos de áudio com `Range` não passam pelo SW.
- Workflow de deploy agora publica `loader.js`, `install-break-fruit.svg` e o ícone 512, e falha o deploy se `sw.js` ou `index.html` referenciarem arquivo que não foi publicado.
- Manifesto PWA com ícones PNG 192 e 512 (o Chrome exige PNG para oferecer a instalação).
- Botões Ranqueado / Treinamento / Instalar refeitos em um bloco de CSS único, com layout que se adapta à largura disponível (nenhum texto cortado de 320 px a 1920 px), foco por teclado e aviso de instalação dentro do jogo no lugar do `alert()`.
- Pedidos ao Supabase do embate têm timeout de 10 s (antes podiam ficar eternamente em "Procurando próximo desafiante…").

## 12/12/2026 — Identidade visual e instalação do Break Fruit
- Ícone do aplicativo redesenhado: cabeça branca do Android maior, posicionada atrás de um bloco azul no tom do combo.
- O botão de instalação e o ícone do aplicativo passam a compartilhar a mesma identidade visual.
- Manifesto PWA passa a oferecer ícone PNG de 192 × 192 para melhorar o reconhecimento pelo Chrome/Android.

## 12/12/2026 — Trilha sonora boliviana
- Integração das três trilhas do pacote `pacote-sons-boliviano`.
- Huayño alegre como música principal das partidas.
- Morenada durante a apresentação de embate.
- Caporales nos últimos 8 segundos do modo ranqueado e durante o modo Fúria.
- Controle de música no HUD, com preferência salva localmente e transições suaves.
- O pacote de músicas passa a ser incluído no processo de publicação do GitHub Pages.
