# MyTable — Contexto para Claude Code

Aplicação web **local** de gestão de mesa de RPG, sem backend, sem autenticação. Roda tanto no navegador (`npm run dev`) quanto como app desktop empacotado via Electron (`npm run dist:win`) para usuários sem conhecimento técnico. Dados persistem via Zustand `persist`, com um backend diferente conforme o ambiente — ver [Persistência](#persistência-storejs--fsstoragejs--electronstoragejs) abaixo.

## Comandos essenciais

```bash
npm run dev          # servidor em http://localhost:5173 (strictPort — falha se a porta estiver ocupada)
npm run build         # build de produção em dist/
npm run electron:dev  # abre uma janela Electron apontando pro dev server (precisa do `npm run dev` já rodando)
npm run dist:win       # build + gera o instalador Windows (.exe) em dist-electron/
```

**Importante:** antes de rodar `npm run dev`, verifique se o servidor já está de pé (ex: checando a porta 5173 ou processos `node` ativos). Se já estiver rodando, não suba uma nova instância — o Vite já faz hot-reload automático a cada alteração salva, então o servidor existente já reflete as mudanças.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Framework | React 18 (JSX, hooks) |
| Build | Vite 5 |
| Desktop | Electron 32 + electron-builder (instalador NSIS para Windows) |
| Estado | Zustand 4 com `persist` middleware → pasta fixa via Node `fs` (Electron), pasta local via File System Access API (navegador), ou `localStorage` (key `mytable-storage`) como último fallback |
| Estilos | CSS customizado em `src/index.css` — **sem framework CSS** |
| Fontes | Cinzel / Cinzel Decorative (títulos) + Crimson Text (corpo) via Google Fonts |

## Estrutura de arquivos

```
electron/
  main.js                      — Processo principal: cria a BrowserWindow, registra os handlers IPC de storage
  preload.js                   — contextBridge: expõe `window.mytable` (isElectron + storage) ao renderer
  storage.js                   — Backend de persistência em pasta fixa (Documentos\MyTable) via Node fs/promises
src/
  main.jsx                    — Entry point React
  App.jsx                     — Tab router (renderiza view ativa)
  store.js                    — Zustand: estado global + todas as actions CRUD
  fsStorage.js                — Backend de persistência em pasta local (File System Access API, modo navegador)
  electronStorage.js          — Wrapper renderer-side que fala com electron/storage.js via IPC (modo desktop)
  index.css                   — Design system completo (variáveis CSS, componentes)
  components/
    Layout.jsx                — App shell: Header + Sidebar com nav por ícone
    Modal.jsx                 — Modal genérico reutilizável (Modal, ModalBody, ModalFoot)
  views/
    MapView.jsx               — Mapa interativo pan/zoom + marcadores de locais
    PlayersView.jsx           — Personagens jogadores (PJs)
    NPCsView.jsx              — NPCs com filtros e busca
    LocationsView.jsx         — Locais agrupados por região em acordeão
    EncountersView.jsx        — Tracker de combate (iniciativa, HP, condições)
    NotesView.jsx             — Notas por categoria com editor/visualizador
    LoreView.jsx              — Imortais, arcos de campanha, itens mágicos
public/
  maps/                       — Mapas de mundo (imagens enviadas pelo usuário, não versionadas)
```

## Modelo de dados (store.js)

Todas as entidades têm `worldId` que as associa a um mundo. O store filtra por `activeWorldId` nas views.

```js
// Entidades principais
worlds[]      { id, name, description, mapImage, system }
regions[]     { id, worldId, name, description, color }
locations[]   { id, worldId, regionId, name, type, description, mapX, mapY,
                npcIds[], pointsOfInterest[], notes, status }
players[]     { id, worldId, name, species, class, subclass, background,
                alignment, level, hp{current,max,temp}, ac, passivePerception,
                proficiencies[], traits{...}, notes, portrait, active }
npcs[]        { id, worldId, name, species, age, role, locationId,
                alignment, personality, appearance, notes, tags[], portrait, isVillain }
immortals[]   { id, worldId, name, domain, gender, alignment, description, relationships[] }
encounters[]  { id, worldId, name, locationId, status, round, currentTurnIndex,
                combatants[], notes }
  combatants  { id, name, type, initiative, hp{current,max,temp}, ac, conditions[],
                defeated, notes }
notes[]       { id, worldId, title, content, category, sessionNumber,
                createdAt, updatedAt, pinned,
                linkedLocationIds[], linkedNpcIds[], linkedPlayerIds[],
                attachments[] }
  attachments   { id, name, mime, dataUrl }   // dataUrl: base64 in memory,
                                               // extracted to worlds/<id>/attachments/
                                               // as a real file when a data folder is connected
items[]       { id, worldId, name, type, rarity, description, holder, notes }
arcs[]        { id, worldId, title, villain, locations[], goal, summary,
                keyItems[], keyEvents[], status }

// UI state
activeWorldId   string
activeTab       'map' | 'players' | 'npcs' | 'locations' | 'encounters' | 'notes' | 'lore'
```

### Actions disponíveis no store

Padrão CRUD para cada entidade:
- `addX(data)` — gera ID automático via `generateId()` (`timestamp-random`)
- `updateX(id, data)` — merge parcial (spread)
- `deleteX(id)`
- Casos especiais: `addCombatant`, `updateCombatant`, `removeCombatant`, `nextTurn` (encontros); `addPOI`, `updatePOI`, `deletePOI` (locais)

### Como filtrar por mundo nas views

```js
const worldItems = useStore(s => s.locations.filter(l => l.worldId === s.activeWorldId));
// ou via helper:
const { locations, players } = useStore(s => s.getWorldEntities(s.activeWorldId));
```

## Design system (index.css)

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

### Convenções de componente

```jsx
// View padrão com split panel:
export function XxxView() {
  const { activeWorldId, xxxs, addXxx, updateXxx, deleteXxx } = useStore();
  const worldXxxs = xxxs.filter(x => x.worldId === activeWorldId);
  // ...
  return (
    <div className="panel-layout">
      <div className="panel-list"> {/* lista + filtros */} </div>
      {selected ? <XxxDetail /> : <div className="panel-empty" />}
      {editing && <EditXxxModal onSave={handleSave} onClose={() => setEditing(null)} />}
    </div>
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

## Persistência (store.js + fsStorage.js + electronStorage.js)

O `storage` passado ao `persist` do zustand em `store.js` é um *dispatcher*
(`dispatchStorage`) que, a cada leitura/escrita, decide entre três backends:

0. **Pasta fixa via Electron (só no app desktop empacotado)** — quando
   `window.mytable?.isElectron` está presente (setado pelo
   `electron/preload.js`), o dispatcher usa sempre
   `electronStorage.js` (`readAllFromElectron`/`writeAllToElectron`/
   `deleteWorldFromElectron`), que fala por IPC com `electron/storage.js` no
   processo principal. Esse backend grava direto em
   `Documentos\MyTable\` usando `fs/promises` do Node — sem picker, sem
   permissão para conceder ou perder, disponível desde o primeiro load. O
   layout no disco é **idêntico** ao do backend de pasta local abaixo (mesmo
   `meta.json`, `worlds/<id>/{world,entities}.json`, `images/`,
   `attachments/`), então "copiar a pasta" continua sendo a forma de fazer
   backup. Fora do Electron, esse branch nunca é usado — `App.jsx` também
   pula inteiramente a tela de "conectar pasta" e `Layout.jsx` esconde o
   indicador de status da pasta quando `isElectron()` é verdadeiro.
1. **Pasta local (preferencial no navegador)** — via File System Access API (`fsStorage.js`),
   só em Chrome/Edge. Não há como o navegador abrir um caminho fixo sozinho
   sem nenhuma ação do usuário (restrição de segurança do próprio browser),
   então o fluxo é desenhado para pedir a permissão o mínimo possível: o
   usuário conecta a pasta `storage/` (na raiz do projeto) **uma única vez**
   (`connectDataFolder()`, exportado por `store.js`); o `FileSystemDirectoryHandle`
   fica salvo no IndexedDB (`mytable-fs` / store `handles`) e é reaproveitado em
   todo carregamento futuro sem pedir de novo — só é necessário reconectar
   (`reconnectDataFolder()`, um único clique) se o navegador esquecer a
   permissão concedida. Layout dentro da pasta conectada:
   ```
   meta.json                        → { activeWorldId, activeTab }
   worlds/<worldId>/world.json      → objeto do mundo
   worlds/<worldId>/entities.json   → { regions, locations, players, npcs,
                                         immortals, encounters, notes, items, arcs }
   worlds/<worldId>/images/         → mapas e retratos como arquivos reais
                                        (world.<ext>, region-<id>.<ext>,
                                        location-<id>.<ext>, npc-<id>.<ext>,
                                        player-<id>.<ext>)
   worlds/<worldId>/attachments/    → anexos de notas como arquivos reais
                                        (<noteId>-<attachmentId>.<ext>)
   ```
   Excluir um mundo (`deleteWorld`) remove a subpasta `worlds/<id>/` do disco;
   importar (`importWorldFromFolder`) lê `world.json`+`entities.json`+`images/`
   de uma pasta escolhida pelo usuário. Ou seja: apagar/copiar/mover essas
   pastas manualmente já É a forma de gerenciar/fazer backup dos dados —
   inclusive trocar um token/mapa é só sobrescrever o arquivo correspondente
   em `images/` com o mesmo nome.
2. **`localStorage` (último fallback)** — usado sempre que não há pasta conectada,
   a permissão foi perdida, ou o navegador não suporta a API (Firefox/Safari).
   Mantém a app 100% funcional sem depender de nenhum recurso opcional.
   Particiona os dados em `mytable-meta` + `mytable-world-{id}` (uma chave por
   mundo) para evitar reescrever tudo a cada alteração.

**Contrato importante do zustand 4.5**: `storage.getItem`/`storage.setItem` do
`persist` trabalham com o objeto `{ state, version }` já desserializado (não
com strings JSON) — o mesmo contrato que `createJSONStorage` implementa ao
redor do `localStorage`. Qualquer novo backend de storage precisa seguir esse
contrato (ver o comentário em `store.js` acima de `worldStorage`).

O `App.jsx` mostra uma tela bloqueante pedindo para conectar/reconectar a
pasta antes de renderizar a aplicação (com opção de "continuar sem pasta").
`Layout.jsx` mostra um indicador do status da pasta no header e oferece
importar mundo tanto de `.zip` quanto de pasta.

## Armazenamento de imagens

Na **UI e no estado do zustand**, mapas (`world.mapImage`, `region.mapImage`,
`location.mapImage`) e retratos (`npc.portrait`, `player.portrait`) são
sempre base64 data URLs — usar `FileReader.readAsDataURL()` e salvar no campo
correspondente via `updateWorld`/`updateRegion`/`updateLocation`/`updateNPC`/
`updatePlayer`, exatamente como hoje. Nenhuma view precisa saber onde/como
isso é persistido.

A conversão para arquivo acontece só na camada de persistência
(`fsStorage.js`): ao salvar num backend com pasta conectada, cada campo de
imagem é extraído para um arquivo real em `worlds/<id>/images/` (ver seção
Persistência acima) e substituído por uma referência `file:<nome>` no JSON;
ao carregar, a referência é lida de volta como base64. No fallback
`localStorage` as imagens continuam embutidas como base64, já que o navegador
não pode gravar arquivos soltos ali.

Anexos de notas (`note.attachments[].dataUrl`) seguem exatamente o mesmo
esquema — base64 na UI/estado, adicionados/removidos via `addNoteAttachment`/
`removeNoteAttachment`, e extraídos para `worlds/<id>/attachments/` só na
persistência em pasta conectada.

## Importante: reset de dados

Para limpar todos os dados e começar do zero:
- **App desktop (Electron)**: apague o conteúdo de `Documentos\MyTable\` (ou
  a pasta inteira) e reabra o app — na próxima leitura ela estará vazia.
- **Com pasta conectada (navegador)**: apague o conteúdo da pasta local conectada (ou a
  pasta inteira) e recarregue a página — na próxima leitura ela estará vazia.
- **Modo `localStorage`**: no console do browser:
  ```js
  localStorage.removeItem('mytable-storage'); // formato antigo, se ainda existir
  localStorage.removeItem('mytable-meta');
  Object.keys(localStorage).filter(k => k.startsWith('mytable-world-')).forEach(k => localStorage.removeItem(k));
  location.reload();
  ```
- Para esquecer a pasta conectada (voltar a pedir no próximo load), apague o
  IndexedDB `mytable-fs` pelo DevTools (Application → IndexedDB).
