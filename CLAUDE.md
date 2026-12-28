# MyTable — Contexto para Claude Code

Gestão de mesa de RPG em dois apps com as mesmas telas, num monorepo npm workspaces (JavaScript, sem TypeScript no front):

- **MyTable Portable** (`apps/portable`): Electron para Windows, 100% local. No desenvolvimento também roda no navegador.
- **MyTable WEB** (`apps/web`): SPA estática na Vercel, com login. Supabase (contas e banco) e Cloudflare R2 (arquivos).

Tudo o que é comum fica em `packages/core`. **Uma feature nova entra no core e vale para os dois**; cada app só fornece armazenamento e telas próprias (pasta de dados, login, link para jogadores).

## Comandos (sempre na raiz)

```bash
npm run setup                # prepara a máquina: instala, sobe o Supabase local, cria usuário de teste
npm run dev:web              # MyTable WEB em :5174 (sobe o backend se preciso; exige Docker)
npm run dev:portable         # Vite em :5173 + janela Electron
npm run dev:portable:browser # só o Vite em :5173 (sem Docker)
npm run lint && npm test     # ESLint e testes de unidade
npm run test:db              # RLS, RPCs e Edge Functions no backend local
npm run test:e2e             # Playwright nos dois apps
npm run build:web            # apps/web/dist
npm run build:portable       # instalador e .exe sem instalação em apps/portable/release
npm run icons                # refaz os ícones dos dois apps a partir de packages/core/icon.svg
npm run db:reset             # recria o banco LOCAL a partir das migrations
```

- **Antes de subir um servidor**, verifique se a porta (5173 ou 5174) já está em uso. O Vite tem hot-reload: o servidor existente já reflete as mudanças.
- `test:e2e` usa o build do Portable (`npm run build -w @mytable/portable`) e faz build e preview da WEB em :5174, com os cabeçalhos de produção. Feche o `dev:web` antes.
- Só um app: `E2E_ONLY=build:web npx playwright test --project=web` ou `E2E_ONLY=portable npx playwright test --project=portable`.
- Usuário local: `mestre@mytable.local` / `mytable123`. E-mails: `http://127.0.0.1:54324`. Painel do banco: `http://127.0.0.1:54323`.

## Estrutura

```
packages/core/src/
  schema.js                  O que compõe um mundo: ENTITY_KEYS, campos de imagem, MIME (sem DOM nem Node)
  store.js                   Zustand: estado e actions CRUD. Não sabe nada de persistência
  services.js                configure({ adapter, assets }): onde cada app pluga seu backend
  AppShell.jsx               App inteiro depois dos dados carregados; telas lazy com barreira de erro
  index.js / viewer.js       Entradas do pacote: editor completo / só o necessário para leitura
  persistence/engine.js      Descobre o que mudou e grava (contrato do adapter documentado no topo)
  persistence/worldFolder.js Layout em disco, usado por Electron, pasta do navegador e .zip
  assets/                    useAssetUrl, AssetImage, fileInputHandler, AttachmentGrid
  transfer/                  Exportar e importar .zip e pasta (formato v2; lê v1)
  components/  views/
apps/portable/
  electron/{main,preload,files,paths}.js Processo principal (empacotado com esbuild)
  src/storage/                          Escolhe entre Electron, pasta conectada e localStorage
apps/web/
  vercel.json                Rewrites, cache e CSP (o `vite preview` aplica os mesmos cabeçalhos)
  src/http.js, supabase.js   Chamadas sem login / com sessão
  src/storage/{adapter,assets,compress}.js   Persistência no Postgres, arquivos no R2, compressão
  src/auth/  src/account/  src/share/        Login, conta, link para jogadores
supabase/
  migrations/  functions/{assets,delete-account}/  tests/  config.jsonc (só ambiente local)
scripts/  e2e/  docs/PUBLICAR.md  .github/workflows/
```

## Modelo de dados

Toda entidade tem `id` e `worldId`. As views filtram por `activeWorldId`.

```js
worlds[]       { id, name, description, mapImage, system }
regions[]      { name, description, color, mapImage }
locations[]    { name, type, regionId, cityId, description, status, notes, mapImage, npcIds[],
                 pointsOfInterest[{ id, name, description }],
                 mapX, mapY, regionMapX, regionMapY, cityMapX, cityMapY }   // % em cada mapa
npcs[]         { name, species, age, role, locationId, alignment, personality, appearance,
                 notes, tags[], portrait, isVillain }
players[]      { name, player, species, class, subclass, background, alignment, level, xp,
                 hp{ current, max, temp }, ac, speed, initiative, passivePerception,
                 proficiencies[], languages[], traits{...}, notes, portrait, active }
encounters[]   { name, description, locationId, mapX, mapY, status, round, currentTurnIndex, notes, createdAt,
                 combatants[{ id, name, type, initiative, hp, ac, conditions[], defeated, notes }] }
notes[]        { title, content, category, sessionNumber, pinned, createdAt, updatedAt,
                 linkedLocationIds[], linkedNpcIds[], linkedPlayerIds[],
                 attachments[{ id, name, mime, dataUrl }] }
loreSections[] { parentId, name, description }          // árvore
loreEntries[]  { sectionId, title, content, tags[], locationIds[], npcIds[], createdAt, updatedAt }

// UI
activeWorldId, activeTab: 'map' | 'locations' | 'npcs' | 'encounters' | 'players' | 'notes' | 'lore'
```

- Actions: `addX`, `updateX(id, parcial)`, `deleteX`, além de `addCombatant`, `addPOI`, `addNoteAttachment`, `nextTurn`, `goToNPC` etc. Ids são `crypto.randomUUID()`; ids antigos continuam válidos.
- Campos de referência terminam em `Id` ou `Ids`. **A importação depende disso** para refazer os vínculos.
- **Tipo de entidade novo**: inclua em `ENTITY_KEYS` (schema.js) e no `initialState` do store, e crie uma migration atualizando o `check` de `entities.type`.
- **Campo de imagem novo**: inclua em `IMAGE_SPECS`.

## Persistência

O motor compara referências do estado (imutável) com o último estado salvo e entrega só a diferença ao adapter, uma gravação por vez. **Nunca altere um objeto do estado no lugar**: a mudança não seria percebida nem salva. Falhas são repetidas e aparecem como "⚠ Não salvo"; os dados nunca mudam de destino em silêncio.

| Onde | Como |
|---|---|
| Electron | `Documentos\MyTable` (instalado) ou `MyTable\` ao lado do `.exe` sem instalação, que não deixa nada no computador (`electron/paths.js`). Por IPC, com escrita atômica. Fechar a janela espera a gravação |
| Navegador (dev) | Pasta conectada (File System Access; handle no IndexedDB `mytable-fs`) ou, sem ela, `localStorage` |
| WEB | Uma linha por entidade no Postgres, pela RPC `save_changes`. Carrega só o mundo ativo; ao voltar à aba, busca o que mudou em outro aparelho. Conflito: vale a última gravação por entidade |

Layout em disco, igual ao do 0.5.0 e **que precisa continuar compatível** (fixtures em `packages/core/test/fixtures`):

```
meta.json                               { activeWorldId, activeTab }
worlds/<id>/{world,entities}.json       campos binários viram "file:<nome>"
worlds/<id>/images/  attachments/       arquivos reais
```

Testes e experimentos com o Electron devem usar `MYTABLE_DATA_DIR=<pasta>` para não tocar nos dados reais.

## Imagens e anexos

Campos de arquivo guardam uma **referência opaca**: `data:` no Portable, `asset:<worldId>/<sha256>.<ext>` na WEB. As telas nunca usam `<img src={campo}>` nem `FileReader`:

- mostrar: `<AssetImage assetRef={x} />` ou `useAssetUrl(x)`
- receber: `onChange={fileInputHandler('portrait' | 'map' | 'attachment', (ref, file) => …)}`

Anexos que não são imagem apenas baixam, nunca abrem como página: um HTML ou SVG vindo de um mundo importado rodaria com a sessão do usuário.

## MyTable WEB: regras de segurança

- Toda tabela tem RLS por `owner_id`. As Edge Functions usam a chave de serviço, que **ignora RLS**: filtre sempre pelo usuário verificado.
- O bucket é privado. A função `assets` confere dono, limites e tamanho real e devolve URLs temporárias; os bytes vão direto entre navegador e R2.
- O link para jogadores publica uma cópia montada em `share/snapshot.js` com lista de campos permitidos. **Campo novo é privado até ser incluído ali.** O teste `apps/web/test/snapshot.test.js` procura vazamentos.
- Origem externa nova (script, imagem, API) exige mudar a CSP em `apps/web/vercel.json`.
- Migrations já publicadas não se editam: crie outra. Ela precisa funcionar com a versão do site ainda no ar.
- O repositório é público: nada de chaves, `.env` ou backups no Git nem em artefatos do Actions.

## Design system (packages/core/src/index.css)

### Variáveis CSS principais

```css
--bg-darkest / --bg-dark / --bg-mid / --bg-panel / --bg-card / --bg-hover / --bg-active
--border / --border-lt
--gold / --gold-lt / --gold-dim      /* acento primário */
--crimson / --crimson-lt             /* perigo / vilão */
--forest / --forest-lt               /* natureza / aliado */
--text / --text-muted / --text-faint
--font-title   /* Cinzel Decorative */
--font-head    /* Cinzel */
--font-body    /* Crimson Text */
--font-ui      /* system-ui */
--font-mono    /* Consolas */
```

### Classes utilitárias de layout

- `.app-shell` — grid principal (header + sidebar + main)
- `.panel-layout` — split horizontal: `.panel-list` + `.panel-detail` ou `.panel-empty`
- `.section-header` / `.section-title` — cabeçalho de painel padronizado
- `.card` / `.card.clickable` / `.card.selected` — cards de entidade
- `.detail-header` / `.detail-section` / `.detail-section-title` — layout de detalhes
- `.info-row` / `.info-key` / `.info-val` — pares chave-valor
- `.stat-box` / `.stat-label` / `.stat-value` — caixas de estatísticas
- `.form-group` / `.form-label` / `.form-input` / `.form-textarea` / `.form-select`
- `.form-row` (2 colunas) / `.form-row-3` (3 colunas)
- `.btn` / `.btn-primary` / `.btn-ghost` / `.btn-danger` / `.btn-sm` / `.btn-icon`
- `.tag` + `.tag-aliado / .tag-vilao / .tag-neutro / .tag-inimigo / .tag-cultista`
- `.badge` — chip inline pequeno
- `.pill` / `.pill.active` — filtro toggleável
- `.hp-bar-wrap` / `.hp-bar.high / .mid / .low`
- `.modal-overlay / .modal-box.sm/.md/.lg/.xl / .modal-head / .modal-body / .modal-foot`
- `.search-wrap` / `.search-input` / `.filter-pills`
- `.map-container / .map-content / .map-marker / .marker-pin / .marker-label`
- `.combatant-row / .combatant-init / .hp-btn / .condition-chip`
- `.note-editor` / `.note-content`
- `.narrow-only` / `.hide-narrow` — só em tela estreita (até 760px) / só em tela larga

### Convenções de componente

```jsx
// View padrão com split panel:
export function XxxView() {
  const { activeWorldId, xxxs, addXxx, updateXxx, deleteXxx } = useStore();
  const worldXxxs = xxxs.filter(x => x.worldId === activeWorldId);
  // ...
  return (
    // PanelLayout: em tela estreita mostra lista OU detalhe, com "← Voltar"
    <PanelLayout detailOpen={!!selected} onBack={() => setSelectedId(null)}>
      <div className="panel-list"> {/* lista + filtros */} </div>
      {selected ? <XxxDetail /> : <div className="panel-empty" />}
      {editing && <EditXxxModal onSave={handleSave} onClose={() => setEditing(null)} />}
    </PanelLayout>
  );
}

// Modal padrão:
function EditXxxModal({ xxx, onSave, onClose }) {
  const isNew = !xxx?.id;
  const [form, setForm] = useState(xxx || { /* defaults */ });
  return (
    <Modal title={isNew ? 'Novo X' : `Editar: ${xxx.name}`} onClose={onClose} size="md">
      <ModalBody>...</ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>
          {isNew ? 'Criar' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}
```
