# Fruit Break — atualização de segurança e ranking (passo a passo)

> **ATUALIZAÇÃO (partida de 1 minuto):** a partida agora dura **60 segundos** em vez de 30. Por isso:
> 1. A migration foi atualizada (aceita partidas de 60 s, teto de 300.000 pontos, 1 envio a cada 40 s). **Rode o arquivo inteiro de novo** no SQL Editor, mesmo que você já tenha rodado a versão anterior: ele é seguro para repetir e substitui as funções.
> 2. **Apague o ranking** (`delete from public.block_break_leaderboard;`). Pontuações de 30 s e de 60 s não são comparáveis. Esse passo deixou de ser opcional.


Esta atualização faz duas coisas: **fecha as brechas do ranking** e **liga o jogo à nova tela de ranking**.
O que você precisa fazer fora do GitHub é só o **Passo 2** (colar um texto no Supabase). Leva uns 5 minutos.

## O problema que existia (para você saber por que isso importa)

Quem abrisse o site podia, com um comando simples, **trocar o nome e a pontuação de qualquer jogador** ou **criar um recorde absurdo** (testei: foi possível inserir 9 trilhões de pontos). A chave que fica no código do site é pública de propósito; a proteção tem que estar no banco, e não estava.

Depois da atualização:

- ninguém escreve direto na tabela; toda pontuação passa por uma função que confere dono, nome, teto de pontos, coerência da partida e frequência;
- cada aparelho tem uma "chave secreta" própria: ninguém mais consegue sobrescrever a pontuação de outra pessoa;
- a escolha de rival e a posição no ranking deixam de baixar 1000 linhas por consulta (ficou leve mesmo com 200 mil jogadores nos meus testes).

---

## Ordem certa (importante)

**1º** rodar o SQL no Supabase (Passo 2) → **2º** publicar o site novo no GitHub (Passo 4). Faça os dois com poucos minutos de diferença: entre um e outro, o ranking do site **antigo** deixa de funcionar (é o efeito de fechar a brecha). Antes do lançamento isso não tem problema.

## Passo 1 — Conferir que o projeto é o certo

1. Abra **supabase.com → seu projeto** (o endereço do projeto começa com `dcuikoeqxkuprjaonbdp`).
2. No menu da esquerda, clique em **Table Editor** e confirme que existe a tabela `block_break_leaderboard`.

## Passo 2 — Rodar o SQL (o único passo fora do GitHub)

1. No menu da esquerda, clique em **SQL Editor** → **New query**.
2. Abra o arquivo `supabase/migrations/20261214000000_secure_ranking.sql` deste repositório, copie **tudo** e cole na janela.
3. Clique em **Run** (ou `Ctrl + Enter`).
4. Deve aparecer **"Success. No rows returned"**. Pode rodar de novo sem medo: ele é seguro para repetir.

> Se aparecer erro dizendo que alguma tabela ou coluna **não existe**, rode antes, na ordem, os arquivos `20261211000000_block_break_leaderboard.sql` e `20261212000000_block_break_competitions.sql` (mesma forma: colar e Run) e depois rode o de segurança de novo.
> Se aparecer qualquer outro erro, **copie a mensagem inteira** e me mande.

### Passo 2b — Limpar dados de teste (recomendo antes de divulgar)

Em uma nova query, rode **uma** destas opções:

| Quero... | Cole e rode |
|---|---|
| Começar o ranking do zero (**obrigatório** ao passar para 1 minuto) | `delete from public.block_break_leaderboard;` |
| Manter os registros atuais, mas travar os `player_id` antigos para ninguém "assumir" | `update public.block_break_leaderboard set secret_hash = 'travado-' \|\| gen_random_uuid()::text where secret_hash is null;` |
| Apagar só pontuações impossíveis | `delete from public.block_break_leaderboard where score > 300000;` |

> Por que isso importa: registros antigos não têm "dono". O primeiro aparelho que enviar uma pontuação com aquele `player_id` passa a ser o dono. Para uma tabela de testes, apagar tudo é o mais simples. Os jogadores que já existiam vão aparecer como novos na primeira partida.

### Passo 2c — Conferir que ficou seguro (30 segundos)

Em uma nova query, cole e rode:

```sql
select
  has_table_privilege('anon','public.block_break_leaderboard','INSERT') as anon_insere,
  has_table_privilege('anon','public.block_break_leaderboard','UPDATE') as anon_altera,
  has_table_privilege('anon','public.block_break_leaderboard','DELETE') as anon_apaga,
  has_column_privilege('anon','public.block_break_leaderboard','secret_hash','SELECT') as anon_le_segredo,
  has_column_privilege('anon','public.block_break_leaderboard','player_id','SELECT') as anon_le_player_id,
  has_column_privilege('anon','public.block_break_leaderboard','score','SELECT') as anon_le_pontos;
```

O resultado certo é **`false` em tudo, menos a última coluna (`anon_le_pontos`), que deve ser `true`**.

## Passo 3 — Subir os arquivos no GitHub

Mesmo caminho das vezes anteriores (**Add file → Upload files** na branch `main`). Envie, substituindo os existentes:

- `index.html`, `ranking.js`, `narrator.js`, `audio-data.js`, `i18n.js`, `share-card.js`, `sw.js`
- a pasta `supabase` (migrations)
- `INSTRUCOES_SUPABASE.md` (este arquivo)

## Passo 4 — Esperar o deploy e testar

1. Aba **Actions**: espere o ✔ verde (1 a 2 minutos). Se ficar vermelho, me mande o texto em vermelho.
2. Abra o jogo e recarregue com **Ctrl + F5** (no celular, feche e abra o navegador duas vezes).
3. Faça este teste curto:
   - [ ] Jogue uma partida **Ranqueada** até o fim.
   - [ ] Na tela de resultado deve aparecer, sozinho, **"Você entrou no ranking! Posição #N de M"** (sem botão "cravar").
   - [ ] Toque em **🏆 Ver ranking**: sua posição, a meta para a próxima posição e o pódio devem aparecer.
   - [ ] Toque no lápis ✎ e troque o nome. O nome deve mudar no ranking.
   - [ ] No Supabase → **Table Editor**, a linha aparece com o nome e a pontuação.
   - [ ] Toque em **⚔ Próximo desafiante** e confira que o rival aparece sem a tela do tabuleiro piscar.
   - [ ] (Opcional) Ligue o modo avião, jogue, e confira o aviso **"Sem conexão. Sua partida ficou guardada"**; ao reconectar, **Tentar de novo** envia.

---

## Manutenção do dia a dia (tudo no SQL Editor)

**Remover um trapaceiro pelo nome**
```sql
delete from public.block_break_leaderboard where nickname = 'NomeDoTrapaceiro';
```

**Ver as últimas pontuações enviadas**
```sql
select nickname, score, last_submit_at from public.block_break_leaderboard order by last_submit_at desc limit 30;
```

**Ver as maiores pontuações (para caçar fraude)**
```sql
select nickname, score, created_at from public.block_break_leaderboard order by score desc limit 20;
```

**Mudar o teto de pontos por partida** (hoje 300.000, para partidas de 1 minuto; o limite está escrito no começo da função)
Abra a migration, troque o número em `c_max_score constant bigint := 300000;` e rode o arquivo inteiro de novo. Se o seu melhor jogador chegar perto do teto, suba o valor.

---

## Jogar offline e o que continua protegido

O jogo agora funciona sem internet depois da primeira visita (todo o áudio já vem dentro do `audio-data.js`). Sem conexão ele usa uma cópia do ranking e dos rivais reais baixados antes (se não houver nenhum, a partida segue sem rival; não existem bots) e **guarda a sua melhor partida para enviar sozinho quando a internet voltar**. O servidor confere essa partida do mesmo jeito que confere as online (teto, coerência dos eventos, dono, frequência). Nada é aceito "porque veio do modo offline".

Cuidados básicos que já estão no jogo: a partida guardada leva uma assinatura feita com a chave do aparelho (editar o `localStorage` na mão faz a partida ser descartada sem enviar nada), só a **melhor** partida pendente fica guardada, e partidas pendentes com mais de 7 dias são descartadas.

## O que isso NÃO resolve (conversa honesta)

1. **Trapaça sofisticada.** O jogo roda no aparelho do jogador, então alguém muito técnico ainda consegue *fabricar* uma partida que pareça plausível. O teto de pontos, a checagem dos eventos e o limite de 1 envio a cada 20 s tornam isso trabalhoso e impedem os absurdos, mas não eliminam. A defesa é olhar o ranking de vez em quando (consulta acima) e remover quem destoar. Prevenção de verdade exige validar a partida no servidor, o que fica para uma versão futura.
2. **Spam de perfis falsos.** Dá para criar muitos jogadores novos (cada um com seu `player_id`). Há um freio geral de 1500 gravações por minuto, que protege o banco, mas não impede poluir o ranking. Se isso acontecer, o próximo passo é exigir um captcha (Cloudflare Turnstile) ou o login anônimo do Supabase.
3. **Trocar de aparelho ou limpar o navegador.** A identidade (`player_id` + chave secreta) fica no aparelho. Quem limpar os dados do navegador vira um jogador novo. Salvar o progresso entre aparelhos depende de **login**, que é a versão 2.
4. **Projeto gratuito do Supabase pausa por inatividade.** Em planos gratuitos, o projeto pode ser **pausado** se ficar uma semana sem uso e o ranking some até você reativar no painel. Antes de divulgar o jogo, confira o plano no painel (**Settings → Billing**) e considere o plano pago quando a divulgação começar.
5. **Nunca coloque a chave `service_role` / "secret" do Supabase em nenhum arquivo do site.** A chave que já está no código (`sb_publishable_...`) é pública por design e pode ficar; a segurança agora está nas funções do banco.
