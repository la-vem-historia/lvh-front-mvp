@AGENTS.md
@SHADCN-STUDIO.md

# Lá Vem História: regras da equipe

O Claude Code de todo mundo que trabalha neste repositório lê este arquivo: Moreno, Arthur e Pedro. Mudança de regra entra por PR, como código. O plano completo do fluxo está no Confluence: [LVH · Fluxo de trabalho entre design e desenvolvimento](https://lavemhistoria.atlassian.net/wiki/spaces/~7120209038997fa02e4a619cf9474f7aea4fe4/pages/6356993).

Escreva sempre em português do Brasil.

## Quem é quem

| Pessoa | Usuário no GitHub | Papel | Para onde vão os PRs |
| --- | --- | --- | --- |
| Moreno | `morenolenn` | Designer | Direto para o Pedro |
| Arthur | a definir | Designer | Primeiro para o Moreno, depois para o Pedro |
| Pedro | `pedroNielson` | Desenvolvedor | Faz a revisão técnica e o merge. É o único que leva mudanças para a `main`. |

Para saber quem está usando o Claude, rode `gh api user --jq .login`. Um login que não seja `morenolenn` nem `pedroNielson` segue as regras do Arthur.

## 1. No começo de toda conversa: a `main` e os PRs abertos

Antes de qualquer outra coisa:

1. **Ache o remote da equipe:** `git remote -v | grep lvh-front-mvp`. No computador do Moreno ele se chama `lvh`, e em geral se chama `origin`. Daqui em diante, ele aparece como `<remote>`.
2. **Busque a `main`:**
   - `git fetch <remote> --prune`
   - `git log --oneline -5 <remote>/main`
3. **Liste os PRs abertos:**
   `gh pr list -R la-vem-historia/lvh-front-mvp --state open --json number,title,author,isDraft,reviewDecision,reviewRequests,headRefOid,updatedAt,url`
4. **Conte à pessoa, em poucas linhas:**
   - o último merge na `main`;
   - quanto a pasta local está atrás (`git rev-list --count HEAD..<remote>/main`);
   - cada PR aberto, com o autor, a situação e de quem é a vez.
5. **Compare os PRs que esperam a pessoa,** por escrito e visualmente (seção 4). Um PR espera a pessoa quando:
   - ela é revisora pedida e ainda não revisou o último commit. Para saber, compare o `headRefOid` com o `commit_id` da última revisão dela: `gh api repos/la-vem-historia/lvh-front-mvp/pulls/<n>/reviews`.
   - ou o PR é dela e recebeu comentário ou pedido de ajuste depois do último commit.

   Os outros PRs aparecem numa linha cada. Compare esses só quando pedirem.
6. **Se o `fetch` ou o `gh` falhar,** avise e não altere nada até resolver.

## 2. Começar uma mudança

- O `main` vai direto para produção na Vercel (https://www.lavemhistoria.com.br). Nunca faça commit nem push direto nele.
- O PR é sempre aberto em `la-vem-historia/lvh-front-mvp`, nunca num fork pessoal.
- Antes de começar, confira nos PRs abertos se alguém já mexe no mesmo assunto ou nos mesmos arquivos. Se sim, avise antes de seguir.
- Toda mudança começa num branch novo a partir do `<remote>/main` que acabou de ser buscado, com nome `feat/…`, `fix/…` ou `docs/…`.
- Commite só os arquivos da tarefa e nunca use `git add -A`. Se a pasta de trabalho tem outras mudanças em andamento, crie um worktree:
  `git worktree add -b feat/<nome> .claude/worktrees/<nome> <remote>/main`
- Se o branch de um PR aberto ficou atrás da `main`, rode `git merge <remote>/main` nele e resolva os conflitos antes de mudar qualquer coisa.

## 3. Subir e revisar

**Antes de subir**

- Num worktree, rode `npm ci` primeiro, porque a Turbopack não aceita `node_modules` como link simbólico.
- Rode `npx next build` e o ESLint nos arquivos alterados.
- Imagens novas do site vão em **WebP**, não em JPG. A exceção é `opengraph-image`, que precisa ser JPG ou PNG: o Next não aceita WebP nesse arquivo, e as redes sociais não mostram WebP na prévia.

**A descrição do PR**

- Vai em português, com resumo, o que muda, pontos para revisar e como testou.
- Se o PR depende de outro que ainda está aberto, a base é o branch do outro PR, e a descrição diz para fazer o merge depois dele.

**Quem revisa**

- **PR do Moreno:** `gh pr create --base main --reviewer pedroNielson`. Mencione o Arthur na descrição (`cc @<usuário do Arthur>`) para ele ser avisado. Ele não precisa aprovar.
- **PR do Arthur:** `gh pr create --draft --base main --reviewer morenolenn`. Não peça revisão ao Pedro: ele entra depois da aprovação do Moreno.
- **O Moreno revisa um PR do Arthur:**
  1. Faça a comparação da seção 4.
  2. Só quando o Moreno disser que aprova, rode `gh pr review <n> --approve`. Se ele pedir ajustes, rode `gh pr review <n> --request-changes` com a lista.
  3. Depois de aprovado, rode `gh pr ready <n>` e `gh pr edit <n> --add-reviewer pedroNielson`.
- **Pedro:** faz a revisão técnica (segurança, infra e custo) e o merge. Mais ninguém faz o merge nem liga o auto-merge.
- **Ajustes pedidos** se resolvem no branch do próprio PR. Depois, responda no PR o que mudou e cite o commit.

## 4. Comparar um PR: por escrito e visualmente

**Por escrito**

- Leia o PR com `gh pr view <n>` e `gh pr diff <n>`.
- Explique em português o que muda para quem usa o site, não linha por linha de código:
  - as páginas afetadas;
  - os textos e os comportamentos que mudam;
  - os riscos, como pagamento, login, dados pessoais, SEO e custo.
- Diga também o que não foi possível conferir.

**Visualmente**

- **Ache as páginas afetadas pelo diff.** Um arquivo `src/app/<rota>/page.tsx` corresponde à rota. Os componentes de `src/components/landing/` aparecem em `/`. Para os outros componentes, procure quem os importa.
- **Os dois endereços:**
  - preview: o link que a Vercel comenta no PR (`gh pr view <n> --comments`), no formato `lvh-lp-mvp-git-<branch>-la-vem-historia.vercel.app`;
  - produção: https://www.lavemhistoria.com.br.
- **Os prints:** abra cada página afetada nos dois endereços, no navegador do Claude, em largura de computador (1440 px) e de celular (390 px). Tire prints das mesmas áreas e mostre lado a lado o antes (produção) e o depois (preview), apontando as diferenças.
- **Login na Vercel:** os previews pedem login. Se aparecer a tela da Vercel, peça para a pessoa entrar na conta dela no navegador do Claude. Sem acesso, rode o branch localmente (`npm run dev` no worktree do PR) e compare com a produção.
- **Telas logadas:** `/app`, o checkout e a conta pedem um código por e-mail para entrar. Compare o que der e diga o que ficou de fora.
- **Sem navegador:** faça só a comparação por escrito e avise.
