# FenglerUp

Ferramenta de gestão de trabalho (tarefas, projetos, docs, metas e tempo) para uso próprio — React + Vite + Supabase, hospedada na Vercel.

## O que tem

- **Hierarquia**: Workspace → Espaços → Pastas → Listas → Tarefas → Subtarefas
- **Views**: Lista, Quadro (kanban com arrastar e soltar), Tabela, Calendário (arrastar para reagendar), Gantt (arrastar/redimensionar, dependências) e Carga de trabalho
- **Tarefa completa**: status por espaço, responsáveis, datas, prioridade, estimativa, pontos, tags, recorrência, campos personalizados, descrição em Markdown, checklists, dependências, anexos (Supabase Storage), comentários, histórico de atividade
- **Controle de tempo**: timer por tarefa, lançamento manual, timesheet semanal, exportação CSV
- **Docs** (wiki com páginas aninhadas, autosave), **Metas** com alvos (número, valor, sim/não, progresso automático por lista)
- **Dashboard**, **Início** (meu trabalho), **Caixa de entrada** (notificações), **busca global** (Ctrl/⌘ + K)
- **Automações** (executadas no banco): ao mudar status / criar tarefa → prioridade, status, responsável, tag, prazo
- **Equipe**: convites por e-mail, papéis (dono, admin, membro, convidado somente leitura), tempo real (Supabase Realtime)
- Responsivo (menu lateral em gaveta no celular), tema claro/escuro, instalável como PWA
- Backup completo em JSON (Configurações → Workspace)

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev
```

## Banco de dados

As migrations estão em `supabase/migrations` (001 = tabelas, 002 = RLS, triggers, RPCs, realtime e storage). Toda a segurança é feita por Row Level Security: cada pessoa só enxerga workspaces dos quais é membro.

## Deploy

Vercel, framework Vite, variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
No Supabase (Authentication → URL Configuration) configure o **Site URL** com o endereço da Vercel para os e-mails de confirmação voltarem ao app.
