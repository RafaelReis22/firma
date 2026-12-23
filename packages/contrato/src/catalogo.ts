/**
 * Catálogo de departamentos e cargos.
 * O escritório só RECONHECE papéis: nenhum cargo daqui cria ou comanda agente.
 * Regra fixa, sem modelo e sem palpite: não reconheceu, vai para "Geral".
 */

export type Bilingue = { pt: string; en: string };

/** `peso` desempata: quem descreve a ação (revisar, testar) vence quem descreve o objeto (frontend, dados). */
export const DEPARTAMENTOS = {
  direcao: { nome: { pt: 'Direção', en: 'Management' }, peso: 0 },
  produto: { nome: { pt: 'Produto', en: 'Product' }, peso: 3 },
  arquitetura: { nome: { pt: 'Arquitetura', en: 'Architecture' }, peso: 3 },
  design: { nome: { pt: 'Design', en: 'Design' }, peso: 2 },
  frontend: { nome: { pt: 'Frontend', en: 'Frontend' }, peso: 1 },
  backend: { nome: { pt: 'Backend', en: 'Backend' }, peso: 1 },
  dados: { nome: { pt: 'Dados', en: 'Data' }, peso: 1 },
  ia: { nome: { pt: 'Inteligência artificial', en: 'AI' }, peso: 1 },
  qualidade: { nome: { pt: 'Qualidade', en: 'Quality' }, peso: 5 },
  revisao: { nome: { pt: 'Revisão de código', en: 'Code review' }, peso: 6 },
  seguranca: { nome: { pt: 'Segurança', en: 'Security' }, peso: 7 },
  infra: { nome: { pt: 'Infraestrutura', en: 'DevOps' }, peso: 2 },
  confiabilidade: { nome: { pt: 'Confiabilidade', en: 'Reliability' }, peso: 4 },
  documentacao: { nome: { pt: 'Documentação', en: 'Documentation' }, peso: 4 },
  entrega: { nome: { pt: 'Entrega', en: 'Delivery' }, peso: 3 },
  pesquisa: { nome: { pt: 'Pesquisa', en: 'Research' }, peso: 4 },
  suporte: { nome: { pt: 'Suporte', en: 'Support' }, peso: 2 },
  marketing: { nome: { pt: 'Marketing', en: 'Marketing' }, peso: 2 },
  geral: { nome: { pt: 'Geral', en: 'General' }, peso: 0 },
} as const satisfies Record<string, { nome: Bilingue; peso: number }>;

export type DepartamentoId = keyof typeof DEPARTAMENTOS;

/**
 * Com quem sentar quando as salas acabam, do mais próximo ao mais distante. Só decide a mesa: departamento e cargo não mudam.
 * Ninguém vai para a Direção: a sala do chefe é dele.
 */
export const VIZINHOS: Record<DepartamentoId, DepartamentoId[]> = {
  direcao: ['produto', 'entrega', 'arquitetura'],
  produto: ['design', 'entrega', 'marketing', 'pesquisa', 'arquitetura'],
  arquitetura: ['backend', 'produto', 'dados', 'infra'],
  design: ['frontend', 'produto', 'marketing'],
  frontend: ['design', 'backend', 'qualidade'],
  backend: ['dados', 'arquitetura', 'frontend', 'infra'],
  dados: ['backend', 'ia', 'arquitetura', 'infra'],
  ia: ['dados', 'pesquisa', 'backend', 'arquitetura'],
  qualidade: ['revisao', 'confiabilidade', 'frontend', 'backend'],
  revisao: ['qualidade', 'seguranca', 'arquitetura', 'backend'],
  seguranca: ['revisao', 'infra', 'confiabilidade', 'qualidade', 'backend'],
  infra: ['confiabilidade', 'backend', 'seguranca', 'dados', 'arquitetura'],
  confiabilidade: ['infra', 'qualidade', 'seguranca', 'backend', 'dados', 'arquitetura'],
  documentacao: ['produto', 'pesquisa', 'suporte', 'marketing', 'design', 'arquitetura'],
  entrega: ['produto', 'infra', 'qualidade', 'revisao', 'arquitetura'],
  pesquisa: ['produto', 'ia', 'documentacao', 'dados', 'arquitetura'],
  suporte: ['qualidade', 'documentacao', 'produto', 'confiabilidade', 'frontend'],
  marketing: ['design', 'produto', 'documentacao', 'pesquisa', 'frontend'],
  geral: ['pesquisa', 'produto', 'documentacao', 'suporte', 'arquitetura', 'backend'],
};

/** "id | cargo | role | termos". Termo sem acento, minúsculo; vale como palavra inteira. */
const TABELA: Record<Exclude<DepartamentoId, 'geral'>, string[]> = {
  direcao: ['principal|Agente principal|Lead agent|'],
  produto: [
    'gerente-de-produto|Gerente de produto|Product manager|product manager,product owner,produto,prd',
    'historias|Autor de histórias|User story writer|user story,user stories,historias de usuario,historia de usuario',
    'requisitos|Analista de requisitos|Requirements analyst|requisitos,requirements,acceptance criteria,criterios de aceite,criterio de aceite',
    'roadmap|Planejador de roadmap|Roadmap planner|roadmap',
    'brainstorm|Agente de ideias|Brainstorming agent|brainstorm,brainstorming,ideias,discovery',
    'negocio|Analista de negócio|Business analyst|business analyst,business model,modelo de negocio,regra de negocio',
    'concorrentes|Analista de mercado|Market analyst|concorrentes,concorrencia,competitor,competitors,market research,pesquisa de mercado',
  ],
  arquitetura: [
    'arquiteto|Arquiteto de software|Software architect|architect,arquiteto,arquitetura,architecture,architecture design,code architect',
    'planejador|Planejador técnico|Technical planner|plan,planner,planejar,planejamento,plano',
    'especificacao|Autor de especificação|Technical spec writer|tech spec,technical specification,especificacao tecnica,especificacao,spec driven,spec driven development,rfc',
    'arquiteto-de-api|Arquiteto de API|API architect|api design,contrato de api,desenho de api,openapi',
    'dependencias|Analista de dependências|Dependency analyst|dependencias,dependencies,dependency',
  ],
  design: [
    'designer|Designer de interface|UI designer|ui designer,ux designer,design,designer,ui ux,ux,layout,figma,direcao visual',
    'design-system|Especialista em design system|Design system specialist|design system,design tokens',
    'prototipo|Prototipador|Prototyper|prototipo,wireframe,prototype,mockup',
    'acessibilidade|Especialista em acessibilidade|Accessibility specialist|acessibilidade,accessibility,a11y',
    'cena-3d|Artista técnico 3D|3D technical artist|3d,cena,cena 3d,blender,threejs,three js,modelagem',
  ],
  frontend: [
    'frontend|Desenvolvedor frontend|Frontend developer|frontend,front end,interface web,tela,telas,pagina,paginas',
    'react|Desenvolvedor React|React developer|react,next js,nextjs,componente,componentes,component',
    'css|Especialista em CSS|CSS specialist|css,tailwind,estilos,responsivo,responsive',
    'typescript|Desenvolvedor TypeScript|TypeScript developer|typescript,javascript,vue,angular,svelte',
    'desempenho-web|Engenheiro de desempenho web|Web performance engineer|web performance,lighthouse,bundle',
  ],
  backend: [
    'backend|Desenvolvedor backend|Backend developer|backend,back end,servidor,server,rotas',
    'java|Desenvolvedor Java|Java developer|java,spring,spring boot,springboot,kotlin,quarkus',
    'node|Desenvolvedor Node.js|Node.js developer|node,node js,nodejs,express,fastify,nestjs',
    'python|Desenvolvedor Python|Python developer|python,django,fastapi,flask',
    'api|Desenvolvedor de API|API developer|api,rest api,graphql,endpoint,endpoints,webhook',
    'integracao|Desenvolvedor de integração|Integration developer|integracao,integration,integrador,mensageria,kafka',
    'linguagens|Desenvolvedor de sistemas|Systems developer|golang,rust,php,laravel,ruby,rails,cpp,csharp,dotnet,flutter,swift',
  ],
  dados: [
    'banco|Engenheiro de banco de dados|Database engineer|banco de dados,database,postgres,postgresql,mysql,mongodb,redis,sql,jpa,prisma',
    'dados|Engenheiro de dados|Data engineer|dados,data engineer,data pipeline,etl,data lake,spark',
    'migracao|Especialista em migração|Migration specialist|migracao,migration,migrations,migracoes',
  ],
  ia: [
    'ia|Engenheiro de IA|AI engineer|ia,ai engineer,llm,machine learning,modelo de linguagem,embeddings,fine tuning,pytorch',
    'prompts|Engenheiro de prompts|Prompt engineer|prompt,prompts,context engineering',
    'rag|Engenheiro de RAG|RAG engineer|rag',
    'agentes|Desenvolvedor de agentes|Agent developer|subagents,subagent,subagentes,agentes de ia,agent developer,multi agent,skills,skill,mcp',
    'avaliacao|Avaliador de IA|AI evaluator|eval,evals,avaliacao de modelo',
  ],
  qualidade: [
    'testes|Especialista em testes|Testing specialist|test,tests,teste,testes,testar,tdd,test driven development,tdd guide,qa,unit test,teste unitario',
    'e2e|Testador de ponta a ponta|E2E tester|e2e,end to end,ponta a ponta,playwright,cypress,e2e runner',
    'carga|Testador de carga|Load tester|teste de carga,load test,load testing,performance test',
    'verificador|Verificador|Verifier|verificador,verificar,verifier,conferir,conferencia,validar,validacao,cobertura,coverage',
    'bugs|Caçador de bugs|Bug hunter|bug,bugs,bug hunter,reproduzir falha,regressao,regression,silent failure hunter',
  ],
  revisao: [
    'revisor|Revisor de código|Code reviewer|code review,code reviewer,revisor,revisar,revisao,reviewer,review,revisor chefe',
    'pull-request|Revisor de pull request|Pull request reviewer|pull request,pr,prs,review pr',
    'merge|Responsável por merge|Merge resolver|merge,conflito,conflitos,merge conflict,rebase,branch,branches',
    'refatoracao|Especialista em refatoração|Refactoring specialist|refatorar,refatoracao,refactor,refactoring,refactor cleaner,code simplifier,clean code,simplificar',
    'divida|Analista de dívida técnica|Technical debt analyst|divida tecnica,technical debt,tech debt',
  ],
  seguranca: [
    'seguranca|Analista de segurança|Security analyst|seguranca,security,security review,security reviewer,owasp,vulnerabilidade,vulnerabilidades,vulnerability,ameacas,auditoria de seguranca',
    'invasao|Testador de invasão|Penetration tester|pentest,penetration test,teste de invasao,atacante',
    'segredos|Guardião de segredos|Secrets specialist|segredos,secrets,lgpd,gdpr,protecao de dados',
    'autenticacao|Engenheiro de autenticação|Authentication engineer|autenticacao,autorizacao,authentication,authorization,oauth,jwt',
  ],
  infra: [
    'devops|Engenheiro de DevOps|DevOps engineer|devops,infra,infraestrutura,infrastructure,terraform,linux',
    'ci-cd|Engenheiro de CI/CD|CI/CD engineer|ci cd,ci,cd,github actions,pipeline de ci,workflow,workflows',
    'nuvem|Engenheiro de nuvem|Cloud engineer|cloud,nuvem,aws,azure,gcp,google cloud,vercel',
    'containers|Especialista em containers|Container specialist|docker,kubernetes,k8s,container,containers',
    'publicacao|Engenheiro de publicação|Deployment engineer|deploy,deployment,publicar,publicacao,instalar,instalacao',
    'build|Responsável por build|Build engineer|build,build fix,build error resolver,build resolver',
  ],
  confiabilidade: [
    'sre|Engenheiro de confiabilidade|SRE|sre,confiabilidade,reliability,incidente,incident',
    'observabilidade|Especialista em observabilidade|Observability engineer|observabilidade,observability,monitoramento,monitoring,logs,metricas,alertas',
    'causa-raiz|Analista de causa raiz|Root cause analyst|causa raiz,root cause',
    'desempenho|Engenheiro de desempenho|Performance engineer|desempenho,performance,otimizar,otimizacao,performance optimizer',
  ],
  documentacao: [
    'redator|Redator técnico|Technical writer|documentacao,documentation,docs,doc updater,documentar,readme,guia,manual',
    'changelog|Responsável pelo changelog|Changelog manager|changelog,release notes,notas de versao',
    'adr|Redator de decisões|ADR writer|adr,registro de decisao',
    'conhecimento|Curador de conhecimento|Knowledge curator|knowledge base,base de conhecimento,wiki,onboarding',
  ],
  entrega: [
    'projeto|Gerente de projeto|Project manager|project manager,gerente de projeto,coordenacao,coordenador,scrum master,sprint,kanban',
    'tarefas|Planejador de tarefas|Task planner|task breakdown,lista de tarefas,tarefas,backlog,tasks',
    'issues|Responsável por issues|Issue manager|issue,issues,triagem,triage',
    'versao|Gerente de versão|Release manager|release,release manager,versao,versionamento,tag',
    'riscos|Gerente de riscos|Risk manager|riscos,risk',
  ],
  pesquisa: [
    'pesquisador|Pesquisador|Researcher|explore,pesquisar,pesquisa,research,researcher,investigar,investigacao,procurar,mapear,buscar,levantar',
    'analista|Analista|Analyst|analisar,analise,analyze,analyzer,examinar,comparar,auditar,auditoria,estudar,aprender',
    'documentacao-externa|Consultor de documentação|Docs researcher|docs lookup,claude code guide,consultar documentacao',
    'prova-de-conceito|Desenvolvedor de prova de conceito|Proof of concept developer|prova de conceito,proof of concept,poc,spike,experimento,benchmark',
  ],
  suporte: [
    'suporte|Agente de suporte|Support agent|suporte,support,help desk,atendimento,feedback',
    'diagnostico|Especialista em diagnóstico|Troubleshooter|diagnostico,troubleshooting,diagnosticar,debug,depurar,corrigir,consertar,fix,resolver erro',
  ],
  marketing: [
    'marketing|Analista de marketing|Marketing analyst|marketing,growth,campanha,redes sociais,social media,linkedin',
    'seo|Especialista em SEO|SEO specialist|seo',
    'texto|Redator|Copywriter|copywriter,copywriting,copy,landing page,texto da pagina',
  ],
};

export interface Cargo { id: string; departamento: DepartamentoId; nome: Bilingue }

const limpar = (t: string) => ` ${t.normalize('NFD').replace(/\p{M}/gu, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

const LINHAS = Object.entries(TABELA).flatMap(([departamento, cargos]) => cargos.map((linha) => {
  const [id = '', pt = '', en = '', termos = ''] = linha.split('|');
  return { cargo: { id, departamento: departamento as DepartamentoId, nome: { pt, en } }, termos: termos.split(',').filter(Boolean) };
}));

/** Todos os cargos, por id. */
export const CARGOS: ReadonlyMap<string, Cargo> = new Map(LINHAS.map(({ cargo }) => [cargo.id, cargo]));

/** Tipos que não dizem nada sobre o papel: só o título decide. */
const GENERICOS = new Set(['general purpose', 'claude', 'subagente', 'agent', 'task', 'principal', 'worker', 'fork']);

/**
 * Departamento e cargo de um agente. Vence, nesta ordem: termo com mais palavras, maior peso do departamento,
 * termo que aparece antes. O tipo do agente (`code-reviewer`) vale mais que o título quando ele diz algo.
 */
export function classificar(a: { papel: 'principal' | 'subagente'; tipoAgente: string; titulo: string | null }): { departamento: DepartamentoId; cargo: string | null } {
  if (a.papel === 'principal') return { departamento: 'direcao', cargo: 'principal' };
  const tipo = limpar(a.tipoAgente.split(':').at(-1) ?? '');
  for (const texto of [GENERICOS.has(tipo.trim()) ? '' : tipo, limpar(a.titulo ?? '')]) {
    const [melhor] = LINHAS.flatMap(({ cargo, termos }) => termos.filter((t) => texto.includes(` ${t} `)).map((t) => ({ cargo, palavras: t.split(' ').length, peso: DEPARTAMENTOS[cargo.departamento].peso as number, onde: texto.indexOf(` ${t} `) })))
      .sort((x, y) => y.palavras - x.palavras || y.peso - x.peso || x.onde - y.onde);
    if (melhor) return { departamento: melhor.cargo.departamento, cargo: melhor.cargo.id };
  }
  return { departamento: 'geral', cargo: null };
}
