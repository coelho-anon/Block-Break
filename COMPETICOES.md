# Competições do Block Break

## O que esta versão implementa no jogo

- Corrida em tempo real contra o próximo jogador acima no ranking.
- Barra comparativa com a pontuação atual e o ritmo histórico do rival.
- Registro de snapshots de pontuação por segundo em cada partida ranqueada.
- Tela de resultado com distância até o próximo jogador e botão de revanche.
- Rankings global, diário (últimas 24 horas) e semanal (últimos 7 dias).

## Configuração obrigatória no Supabase

1. Abra o SQL Editor do projeto Supabase usado pelo Block Break.
2. Execute primeiro `supabase/migrations/20261211000000_block_break_leaderboard.sql`, caso ainda não tenha executado.
3. Execute `supabase/migrations/20261212000000_block_break_competitions.sql`.

A publicação (GitHub Actions) copia os arquivos do repositório diretamente; o `Block-Break-desafios-v3.zip` é só um histórico e não é usado no deploy. A tabela usada continua sendo `public.block_break_leaderboard`, separada de qualquer tabela do 2048.

## Amigos e desafios diretos

A migração cria `block_break_friend_requests` e `block_break_challenges`, com RLS restrita a usuários autenticados. O jogo atual identifica o visitante por um UUID local anônimo e ainda não possui fluxo de cadastro/login do Supabase Auth. Por segurança, não foi habilitada uma interface pública que permita forjar amizades ou resultados de desafios. Para ativar essas duas funções, é necessário configurar Supabase Auth e vincular `player_id` ao `auth.uid()`; depois disso, a interface de convites, aceite/recusa e desafios pode ser ligada a essas tabelas.

## Observações

- Partidas antigas continuam aparecendo nos rankings, mas não terão curva de ritmo; o fantasma passa a funcionar para partidas registradas após a migração.
- O ranking público atual ainda usa o modelo de pontuação do projeto. `player_id` gerado no navegador serve para agrupar partidas no protótipo, não é autenticação forte nem proteção contra trapaças.
- Os períodos diário e semanal usam janelas móveis de 24 horas e 7 dias.
