
import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, GeoJSON } from "react-leaflet";
import "leaflet/dist/leaflet.css";

/* =====================================================================
   GESTÃO INTEGRADA – Painel de integração entre Secretarias
   Assistência Social · Educação · Saúde
   ===================================================================== */

const API = import.meta.env.VITE_API_URL || "http://localhost:3001";

/* ---------- utilidades ---------- */

const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();

const fix = (s) => {
  if (typeof s !== "string") return s;
  try {
    return decodeURIComponent(escape(s));
  } catch {
    return s;
  }
};

const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
const pct = (n) => `${(n || 0).toFixed(1).replace(".", ",")}%`;
const sum = (a, f) =>
  a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const sim = (v) => norm(v) === "SIM";

async function get(path) {
  const r = await fetch(`${API}${path}`);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

/* ---------- dados de demonstração ---------- */

const DEMO = {
  e22: [
    { rpa: 1, cod_escola: 90, escola: "ALMIRANTE SOARES DUTRA", bairro: "CABANGA", qtd_alunos: 403, qtd_professores: 11, escola_climatizada: "SIM", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 289, escola: "CIDADAO HERBERT DE SOUZA", bairro: "SANTO AMARO", qtd_alunos: 175, qtd_professores: 13, escola_climatizada: "NÃO", biblioteca: "NÃO", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 256, escola: "DO COQUE", bairro: "ILHA JOANA BEZERRA", qtd_alunos: 619, qtd_professores: 20, escola_climatizada: "NÃO", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 91, escola: "DOS COELHOS", bairro: "COELHOS", qtd_alunos: 775, qtd_professores: 26, escola_climatizada: "NÃO", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 6, cod_escola: 129, escola: "SALETE MATIAS BORGES", bairro: "IMBIRIBEIRA", qtd_alunos: 50, qtd_professores: 4, escola_climatizada: "NÃO", biblioteca: "NÃO", sala_recurso: "NÃO", quadra_coberta: "NÃO" },
  ],

  e23: [
    { rpa: 1, cod_escola: 90, escola: "ALMIRANTE SOARES DUTRA", bairro: "CABANGA", qtd_alunos: 429, qtd_professores: 13, escola_climatizada: "SIM", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 289, escola: "CIDADAO HERBERT DE SOUZA", bairro: "SANTO AMARO", qtd_alunos: 163, qtd_professores: 11, escola_climatizada: "NÃO", biblioteca: "NÃO", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 256, escola: "DO COQUE", bairro: "ILHA JOANA BEZERRA", qtd_alunos: 622, qtd_professores: 18, escola_climatizada: "NÃO", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 1, cod_escola: 91, escola: "DOS COELHOS", bairro: "COELHOS", qtd_alunos: 730, qtd_professores: 24, escola_climatizada: "NÃO", biblioteca: "SIM", sala_recurso: "SIM", quadra_coberta: "NÃO" },
    { rpa: 6, cod_escola: 129, escola: "SALETE MATIAS BORGES", bairro: "IMBIRIBEIRA", qtd_alunos: 46, qtd_professores: 4, escola_climatizada: "NÃO", biblioteca: "NÃO", sala_recurso: "NÃO", quadra_coberta: "NÃO" },
  ],

  saude: [
    { tipo_unidade: "UPA", nome_oficial: "UPA Ibura", rpa: 6, bairro: "IBURA", tipo_servico: "Serviço de Pronto Atendimento" },
    { tipo_unidade: "Policlínica", nome_oficial: "Policlínica Amaury Coutinho", rpa: 2, bairro: "Campina do Barreto", tipo_servico: "Policlínica" },
    { tipo_unidade: "Academia da Cidade", nome_oficial: "Academia da Cidade Pólo 13 de Maio", rpa: 1, bairro: "Santo Amaro", tipo_servico: "Pólo de Academia da Cidade" },
  ],

  cras: [
    { nome: "CRAS Santo Amaro", bairro: "Santo Amaro", capacidade: "5.000 famílias referenciadas" },
    { nome: "CRAS Joana Bezerra/Coque", bairro: "São José", capacidade: "5.000 famílias referenciadas" },
    { nome: "CRAS Pina", bairro: "Pina", capacidade: "5.000 famílias referenciadas" },
  ],
};

/* ---------- normalização dos registros da API ---------- */

const mapSaude = (r) => ({
  ...r,
  tipo: fix(String(r.tipo_unidade || "").split("|").pop()),
  nome: fix(r.nome_oficial),
  bairro: fix(r.bairro),
  rpa: r.rpa == null ? null : Number(r.rpa),
});

const mapCras = (r) => ({
  nome: r.nome ?? r.q0_1,
  bairro: r.bairro ?? r.q0_6,
  capacidade: r.capacidade ?? r.q0_19 ?? "5.000 famílias referenciadas",
  lat: r.latitude,
  lon: r.longitude,
});

const capFamilias = (c) =>
  Number(String(c.capacidade).replace(/\D/g, "").slice(0, 5)) || 5000;

/* ---------- indicadores integrados por RPA ---------- */

function buildIndicators({ e22, e23, saude, cras }) {
  const prev = new Map(e22.map((e) => [e.cod_escola, e]));
  const bairroRpa = new Map(
    [...e23, ...e22].map((e) => [norm(e.bairro), e.rpa])
  );

  saude.forEach((s) => {
    if (s.rpa && !bairroRpa.has(norm(s.bairro))) {
      bairroRpa.set(norm(s.bairro), s.rpa);
    }
  });

  const escolas = e23.map((e) => {
    const p = prev.get(e.cod_escola);
    const delta =
      p && p.qtd_alunos
        ? ((e.qtd_alunos - p.qtd_alunos) / p.qtd_alunos) * 100
        : 0;

    const carencia = [
      e.escola_climatizada,
      e.biblioteca,
      e.sala_recurso,
      e.quadra_coberta,
    ].filter((v) => !sim(v)).length;

    return {
      ...e,
      delta,
      evasao: Math.max(0, -delta),
      carencia,
    };
  });

  const crasRpa = cras.map((c) => ({
    ...c,
    rpa: bairroRpa.get(norm(c.bairro)) ?? null,
  }));

  const rpas = [...new Set(escolas.map((e) => e.rpa))]
    .filter(Boolean)
    .sort();

  const porRpa = rpas.map((rpa) => {
    const es = escolas.filter((e) => e.rpa === rpa);
    const sa = saude.filter((s) => s.rpa === rpa);
    const cr = crasRpa.filter((c) => c.rpa === rpa);

    const alunos23 = sum(es, (e) => e.qtd_alunos);
    const alunos22 = sum(es, (e) => prev.get(e.cod_escola)?.qtd_alunos);

    const evasao = alunos22
      ? Math.max(0, ((alunos22 - alunos23) / alunos22) * 100)
      : 0;

    const carencia = es.length
      ? (sum(es, (e) => e.carencia) / (es.length * 4)) * 100
      : 0;

    const alunosPorUnidade = sa.length ? alunos23 / sa.length : alunos23;
    const alunosPorCras = cr.length ? alunos23 / cr.length : alunos23;

    const risco = Math.min(
      100,
      Math.min(evasao * 4, 100) * 0.3 +
        carencia * 0.3 +
        Math.min(alunosPorUnidade / 100, 100) * 0.2 +
        Math.min(alunosPorCras / 200, 100) * 0.2
    );

    return {
      rpa,
      escolas: es.length,
      alunos23,
      alunos22,
      evasao,
      carencia,
      unidades: sa.length,
      cras: cr.length,
      alunosPorUnidade,
      alunosPorCras,
      risco,
    };
  });

  return { escolas, crasRpa, porRpa };
}

/* ---------- componentes ---------- */

const Kpi = ({ label, value, hint, tone }) => (
  <div className={`kpi ${tone || ""}`}>
    <span>{label}</span>
    <strong>{value}</strong>
    {hint && <small>{hint}</small>}
  </div>
);

function Bars({ data, label, value, color = "#2563eb", format = fmt, max }) {
  const m = max ?? Math.max(...data.map(value), 1);

  return (
    <div className="bars">
      {data.map((d, i) => (
        <div className="bar-row" key={i}>
          <span className="bar-label" title={label(d)}>
            {label(d)}
          </span>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{
                width: `${(value(d) / m) * 100}%`,
                background:
                  typeof color === "function" ? color(d) : color,
              }}
            />
          </div>
          <span className="bar-val">{format(value(d))}</span>
        </div>
      ))}
    </div>
  );
}

const riskColor = (r) =>
  r >= 60 ? "#dc2626" : r >= 40 ? "#f59e0b" : "#16a34a";

const Card = ({ title, sub, children }) => (
  <section className="card">
    <h3>{title}</h3>
    {sub && <p className="sub">{sub}</p>}
    {children}
  </section>
);

function Table({ cols, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.h}>{c.h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c.h}>{c.v(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- NOVO: MAPA TERRITORIAL ---------- */

function MapaTerritorial({ porRpa, rpaSelecionada }) {
  const [geojson, setGeojson] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    get("/rpas")
      .then((dados) => {
        if (!dados.features || dados.features.length === 0) {
          throw new Error("Nenhuma região foi encontrada na API.");
        }
        setGeojson(dados);
      })
      .catch((err) => {
        console.error("Erro ao carregar mapa:", err);
        setErro(err.message);
      });
  }, []);

  const cores = {
    1: "#2563eb",
    2: "#16a34a",
    3: "#eab308",
    4: "#9333ea",
    5: "#ea580c",
    6: "#0891b2",
  };

  const estiloRpa = (feature) => {
    const numero = Number(feature.properties?.rpa);

    const selecionada =
      rpaSelecionada === "todas" ||
      String(numero) === String(rpaSelecionada);

    return {
      color: "#ffffff",
      weight: selecionada ? 2.5 : 1,
      fillColor: cores[numero] || "#94a3b8",
      fillOpacity: selecionada ? 0.65 : 0.12,
      opacity: selecionada ? 1 : 0.5,
    };
  };

  const configurarRegiao = (feature, layer) => {
    const numero = Number(feature.properties?.rpa);
    const dados = porRpa.find((p) => Number(p.rpa) === numero);

    layer.bindTooltip(`RPA ${numero}`, {
      permanent: false,
      direction: "center",
    });

    layer.bindPopup(`
      <div style="min-width:190px">
        <strong>Região Político-Administrativa ${numero}</strong>
        <hr />
        <p><b>Escolas:</b> ${dados ? fmt(dados.escolas) : "—"}</p>
        <p><b>Alunos em 2023:</b> ${dados ? fmt(dados.alunos23) : "—"}</p>
        <p><b>Unidades de saúde:</b> ${dados ? fmt(dados.unidades) : "—"}</p>
        <p><b>CRAS:</b> ${dados ? fmt(dados.cras) : "—"}</p>
        <p><b>Índice de risco:</b> ${dados ? dados.risco.toFixed(0) : "—"}</p>
      </div>
    `);
  };

  if (erro) {
    return (
      <Card title="Mapa Territorial do Recife">
        <p>
          Não foi possível carregar o mapa: {erro}
        </p>
        <p>
          Verifique se a rota /rpas está disponível na API.
        </p>
      </Card>
    );
  }

  if (!geojson) {
    return (
      <Card title="Mapa Territorial do Recife">
        Carregando regiões...
      </Card>
    );
  }

  return (
    <Card
      title="Mapa Territorial do Recife"
      sub="Divisão territorial das seis Regiões Político-Administrativas. Clique em uma região para consultar seus indicadores."
    >
      <div className="legenda-mapa">
        {[1, 2, 3, 4, 5, 6].map((numero) => (
          <span className="item-legenda" key={numero}>
            <span
              className="cor-legenda"
              style={{ background: cores[numero] }}
            />
            RPA {numero}
          </span>
        ))}
      </div>

      <MapContainer
        center={[-8.05, -34.9]}
        zoom={11}
        scrollWheelZoom={true}
        style={{
          height: "580px",
          width: "100%",
          borderRadius: "12px",
          zIndex: 1,
        }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <GeoJSON
          data={geojson}
          style={estiloRpa}
          onEachFeature={configurarRegiao}
          key={rpaSelecionada}
        />
      </MapContainer>

      <p className="dica-mapa">
        Dica: clique em uma das regiões coloridas para visualizar os dados
        daquela RPA. O filtro de RPA no cabeçalho também destaca a região
        selecionada.
      </p>
    </Card>
  );
}

/* ---------- APLICAÇÃO ---------- */

export default function App() {
  const [raw, setRaw] = useState(null);
  const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState("geral");
  const [rpa, setRpa] = useState("todas");
  const [busca, setBusca] = useState("");
  const [iniciou, setIniciou] = useState(false);

  useEffect(() => {
    Promise.all([
      get("/escolas?ano=2022"),
      get("/escolas?ano=2023"),
      get("/saude"),
      get("/cras"),
    ])
      .then(([e22, e23, saude, cras]) =>
        setRaw({
          e22,
          e23,
          saude: saude.map(mapSaude),
          cras: cras.map(mapCras),
        })
      )
      .catch(() => {
        setDemo(true);
        setRaw({
          ...DEMO,
          saude: DEMO.saude.map(mapSaude),
          cras: DEMO.cras.map(mapCras),
        });
      });
  }, []);

  const ind = useMemo(
    () => (raw ? buildIndicators(raw) : null),
    [raw]
  );

  if (!iniciou) {
    return (
      <div className="tela-inicial">
        <style>{CSS}</style>

        <div className="inicio-conteudo">
          <h1>Gestão Integrada</h1>

          <h2>Rede de Proteção Social do Recife</h2>

          <p>
            Integração de dados das Secretarias de
            Assistência Social, Educação e Saúde.
          </p>

          <button
            className="btn-iniciar"
            onClick={() => setIniciou(true)}
          >
            Iniciar
          </button>
        </div>
      </div>
    );
  }

  if (!ind) {
    return (
      <div className="loading">
        Carregando dados integrados…
      </div>
    );
  }

  const { escolas, crasRpa, porRpa } = ind;

  const sel = (x) =>
    rpa === "todas" || String(x.rpa) === rpa;

  const q = norm(busca);

  const escF = escolas
    .filter(sel)
    .filter(
      (e) =>
        !q || norm(e.escola + " " + e.bairro).includes(q)
    );

  const saudeF = raw.saude
    .filter(sel)
    .filter(
      (s) =>
        !q ||
        norm(s.nome + " " + s.tipo + " " + s.bairro).includes(q)
    );

  const crasF = crasRpa
    .filter(sel)
    .filter(
      (c) =>
        !q || norm(c.nome + " " + c.bairro).includes(q)
    );

  const porRpaF = porRpa.filter(
    (p) => rpa === "todas" || String(p.rpa) === rpa
  );

  const totAlunos = sum(porRpaF, (p) => p.alunos23);
  const totAlunos22 = sum(porRpaF, (p) => p.alunos22);

  const evasaoGeral = totAlunos22
    ? Math.max(0, ((totAlunos22 - totAlunos) / totAlunos22) * 100)
    : 0;

  const criticas = escF.filter(
    (e) => e.evasao > 5 && e.carencia >= 3
  );

  const tabs = [
    ["geral", "Visão geral"],
    ["assistencia", "Assistência Social"],
    ["educacao", "Educação"],
    ["saude", "Saúde"],
    ["cruzamento", "Cruzamento"],
    ["mapa", "Mapa Territorial"],
  ];

  return (
    <div className="app">
      <style>{CSS}</style>

      <header>
        <div>
          <h1>Gestão Integrada</h1>
          <p>Integração de dados entre Secretarias · Recife</p>
        </div>

        <div className="filters">
          <input
            placeholder="Buscar escola ou bairro…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />

          <select
            value={rpa}
            onChange={(e) => setRpa(e.target.value)}
          >
            <option value="todas">Todas as RPAs</option>
            {porRpa.map((p) => (
              <option key={p.rpa} value={p.rpa}>
                RPA {p.rpa}
              </option>
            ))}
          </select>
        </div>
      </header>

      {demo && (
        <div className="banner">
          API indisponível em {API} — exibindo dados de demonstração.
        </div>
      )}

      <nav>
        {tabs.map(([k, l]) => (
          <button
            key={k}
            className={tab === k ? "on" : ""}
            onClick={() => setTab(k)}
          >
            {l}
          </button>
        ))}
      </nav>

      <main>

  {tab === "geral" && (
    <>
      <div className="elo-vita-banner">
        <span className="elo-vita-tag">ELO VITA</span>
        <h3>Inteligência Territorial</h3>
        <p>
          A ELO VITA é uma empresa de tecnologia dedicada a centralizar
          a inteligência territorial do Recife em uma única plataforma.
          Por meio da integração e visualização de dados, conectamos
          informações estratégicas das áreas de educação, saúde e
          assistência social, contribuindo para uma gestão pública
          mais integrada, inteligente e eficiente.
        </p>
      </div>
            <div className="kpis">
              <Kpi
                label="Alunos matriculados (2023)"
                value={fmt(totAlunos)}
                hint={`${escF.length} escolas`}
              />

              <Kpi
                label="Variação de matrículas 22→23"
                value={pct(-evasaoGeral)}
                tone={evasaoGeral > 3 ? "bad" : "ok"}
                hint="proxy de evasão"
              />

              <Kpi
                label="Unidades de saúde"
                value={fmt(saudeF.length)}
              />

              <Kpi
                label="CRAS"
                value={fmt(crasF.length)}
                hint={`${fmt(sum(crasF, capFamilias))} famílias referenciadas`}
              />

              <Kpi
                label="Escolas em alerta"
                value={fmt(criticas.length)}
                tone={criticas.length ? "bad" : "ok"}
                hint="queda >5% + carência de infraestrutura"
              />
            </div>

            <div className="grid2">
              <Card
                title="Índice de risco integrado por RPA"
                sub="Combina evasão, carência escolar e pressão sobre saúde e assistência (0–100)"
              >
                <Bars
                  data={porRpa}
                  label={(d) => `RPA ${d.rpa}`}
                  value={(d) => d.risco}
                  color={(d) => riskColor(d.risco)}
                  format={(v) => v.toFixed(0)}
                  max={100}
                />
              </Card>

              <Card
                title="Evasão escolar por RPA"
                sub="Queda percentual de matrículas entre 2022 e 2023"
              >
                <Bars
                  data={porRpa}
                  label={(d) => `RPA ${d.rpa}`}
                  value={(d) => d.evasao}
                  format={pct}
                  color="#7c3aed"
                />
              </Card>
            </div>
          </>
        )}

        {tab === "assistencia" && (
          <>
            <div className="kpis">
              <Kpi
                label="CRAS na rede"
                value={fmt(crasF.length)}
              />

              <Kpi
                label="Famílias referenciadas"
                value={fmt(sum(crasF, capFamilias))}
              />

              <Kpi
                label="Alunos por CRAS"
                value={fmt(crasF.length ? totAlunos / crasF.length : 0)}
                hint="pressão de demanda territorial"
              />
            </div>

            <Card
              title="Unidades CRAS"
              sub="Famílias em risco acompanhadas por território"
            >
              <Table
                rows={crasF}
                cols={[
                  { h: "CRAS", v: (r) => r.nome },
                  { h: "Bairro", v: (r) => r.bairro },
                  { h: "RPA", v: (r) => r.rpa ?? "—" },
                  { h: "Capacidade", v: (r) => r.capacidade },
                ]}
              />
            </Card>

            <Card
              title="Alunos por CRAS em cada RPA"
              sub="Quanto maior, maior a pressão sobre a assistência social"
            >
              <Bars
                data={porRpaF}
                label={(d) => `RPA ${d.rpa}`}
                value={(d) => d.alunosPorCras}
                color="#0891b2"
              />
            </Card>
          </>
        )}

        {tab === "educacao" && (
          <>
            <div className="kpis">
              <Kpi label="Escolas" value={fmt(escF.length)} />

              <Kpi
                label="Alunos"
                value={fmt(sum(escF, (e) => e.qtd_alunos))}
              />

              <Kpi
                label="Professores"
                value={fmt(sum(escF, (e) => e.qtd_professores))}
              />

              <Kpi
                label="Sem biblioteca"
                value={fmt(
                  escF.filter((e) => !sim(e.biblioteca)).length
                )}
              />

              <Kpi
                label="Sem climatização"
                value={fmt(
                  escF.filter((e) => !sim(e.escola_climatizada)).length
                )}
              />
            </div>

            <Card
              title="Escolas com maior queda de matrículas"
              sub="Cruzamento 2022 × 2023 com carência de infraestrutura"
            >
              <Table
                rows={[...escF]
                  .sort((a, b) => b.evasao - a.evasao)
                  .slice(0, 25)}
                cols={[
                  { h: "Escola", v: (r) => r.escola },
                  { h: "Bairro", v: (r) => r.bairro },
                  { h: "RPA", v: (r) => r.rpa },
                  { h: "Alunos 2023", v: (r) => fmt(r.qtd_alunos) },
                  {
                    h: "Variação",
                    v: (r) => (
                      <b
                        style={{
                          color: r.delta < 0 ? "#dc2626" : "#16a34a",
                        }}
                      >
                        {pct(r.delta)}
                      </b>
                    ),
                  },
                  { h: "Carência (0–4)", v: (r) => r.carencia },
                ]}
              />
            </Card>
          </>
        )}

        {tab === "saude" && (
          <>
            <div className="kpis">
              <Kpi
                label="Unidades de saúde"
                value={fmt(saudeF.length)}
              />

              <Kpi
                label="Tipos de unidade"
                value={fmt(new Set(saudeF.map((s) => s.tipo)).size)}
              />

              <Kpi
                label="Alunos por unidade"
                value={fmt(saudeF.length ? totAlunos / saudeF.length : 0)}
                hint="demanda territorial"
              />
            </div>

            <div className="grid2">
              <Card title="Unidades por tipo">
                <Bars
                  data={Object.entries(
                    saudeF.reduce(
                      (a, s) => (
                        (a[s.tipo] = (a[s.tipo] || 0) + 1), a
                      ),
                      {}
                    )
                  )
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 12)}
                  label={(d) => d[0]}
                  value={(d) => d[1]}
                  color="#16a34a"
                />
              </Card>

              <Card
                title="Alunos por unidade de saúde"
                sub="Pressão de demanda por RPA"
              >
                <Bars
                  data={porRpa}
                  label={(d) => `RPA ${d.rpa}`}
                  value={(d) => d.alunosPorUnidade}
                  color="#0d9488"
                />
              </Card>
            </div>

            <Card title="Rede de atenção">
              <Table
                rows={saudeF.slice(0, 50)}
                cols={[
                  { h: "Unidade", v: (r) => r.nome },
                  { h: "Tipo", v: (r) => r.tipo },
                  { h: "Bairro", v: (r) => r.bairro },
                  { h: "RPA", v: (r) => r.rpa ?? "—" },
                ]}
              />
            </Card>
          </>
        )}

        {tab === "cruzamento" && (
          <Card
            title="Integração Assistência × Educação × Saúde"
            sub="Uma linha por RPA, com os três indicadores lado a lado"
          >
            <Table
              rows={[...porRpaF].sort((a, b) => b.risco - a.risco)}
              cols={[
                { h: "RPA", v: (r) => r.rpa },
                { h: "Escolas", v: (r) => r.escolas },
                { h: "Alunos 2023", v: (r) => fmt(r.alunos23) },
                { h: "Evasão", v: (r) => pct(r.evasao) },
                { h: "Carência escolar", v: (r) => pct(r.carencia) },
                { h: "Unid. saúde", v: (r) => r.unidades },
                { h: "CRAS", v: (r) => r.cras },
                {
                  h: "Alunos/unid. saúde",
                  v: (r) => fmt(r.alunosPorUnidade),
                },
                {
                  h: "Risco",
                  v: (r) => (
                    <span
                      className="pill"
                      style={{ background: riskColor(r.risco) }}
                    >
                      {r.risco.toFixed(0)}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        )}

        {/* NOVA ABA DO MAPA */}
        {tab === "mapa" && (
          <MapaTerritorial
            porRpa={porRpa}
            rpaSelecionada={rpa}
          />
        )}
      </main>

      <footer>
        Evasão = queda de matrículas 2022→2023. Vulnerabilidade = proxy por
        carência de infraestrutura escolar. Para famílias em risco e tempo
        de resposta reais, conecte as tabelas do CadÚnico/SUAS.
      </footer>
    </div>
  );
}

/* ---------- estilos ---------- */

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#f1f5f9;font-family:Inter,system-ui,sans-serif;color:#0f172a}

.app{max-width:1200px;margin:0 auto;padding:20px}

header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px}
h1{margin:0;font-size:26px}
header p{margin:2px 0 0;color:#64748b}

.filters{display:flex;gap:8px}
.filters input,.filters select{padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font-size:14px}

.banner{background:#fef3c7;border:1px solid #fcd34d;padding:10px 14px;border-radius:8px;margin-bottom:12px;font-size:14px}

nav{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
nav button{border:0;background:#e2e8f0;padding:9px 16px;border-radius:999px;cursor:pointer;font-size:14px;font-weight:500}
nav button.on{background:#1e40af;color:#fff}

.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:16px}
.kpi{background:#fff;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:4px;border-left:4px solid #2563eb;box-shadow:0 1px 2px #0001}
.kpi.bad{border-color:#dc2626}
.kpi.ok{border-color:#16a34a}
.kpi span{font-size:13px;color:#64748b}
.kpi strong{font-size:26px}
.kpi small{color:#94a3b8;font-size:12px}

.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:16px}

.card{background:#fff;border-radius:12px;padding:18px;margin-bottom:16px;box-shadow:0 1px 2px #0001}
.card h3{margin:0 0 2px;font-size:16px}
.sub{margin:0 0 14px;color:#64748b;font-size:13px}

.bar-row{display:grid;grid-template-columns:130px 1fr 70px;align-items:center;gap:10px;margin:7px 0;font-size:13px}
.bar-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar-track{background:#e2e8f0;height:14px;border-radius:7px;overflow:hidden}
.bar-fill{height:100%;border-radius:7px;transition:width .4s}
.bar-val{text-align:right;font-variant-numeric:tabular-nums;color:#475569}

.table-wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th{text-align:left;color:#64748b;font-weight:600;padding:8px;border-bottom:2px solid #e2e8f0;white-space:nowrap}
td{padding:8px;border-bottom:1px solid #f1f5f9}
tr:hover td{background:#f8fafc}

.pill{color:#fff;padding:3px 10px;border-radius:999px;font-weight:600}
.loading{padding:60px;text-align:center;color:#64748b}
footer{color:#94a3b8;font-size:12px;margin-top:8px;line-height:1.5}

/* Tela inicial */

.tela-inicial{
  min-height:100vh;
  display:flex;
  align-items:center;
  justify-content:center;
  text-align:center;
  background:linear-gradient(135deg,#0f172a,#1e40af);
  color:white;
  padding:25px;
}

.inicio-conteudo{max-width:700px}
.inicio-conteudo h1{font-size:42px;margin-bottom:15px}
.inicio-conteudo h2{font-size:24px;margin-bottom:20px}
.inicio-conteudo p{font-size:17px;line-height:1.7;color:#dbeafe;margin-bottom:35px}

.btn-iniciar{
  background:white;
  color:#1e40af;
  border:none;
  padding:15px 45px;
  border-radius:10px;
  font-size:18px;
  font-weight:bold;
  cursor:pointer;
}

.btn-iniciar:hover{
  background:#dbeafe;
  transform:scale(1.05);
  transition:0.2s;
}

/* NOVOS ESTILOS DO MAPA */

.legenda-mapa{
  display:flex;
  gap:18px;
  flex-wrap:wrap;
  margin-bottom:16px;
}

.item-legenda{
  display:inline-flex;
  align-items:center;
  gap:6px;
  font-size:13px;
}

.cor-legenda{
  width:13px;
  height:13px;
  border-radius:3px;
  display:inline-block;
}

.dica-mapa{
  margin:12px 0 0;
  color:#64748b;
  font-size:13px;
  line-height:1.5;
}

@media(max-width:600px){
  .app{padding:12px}
  .filters{width:100%;flex-wrap:wrap}
  .filters input,.filters select{flex:1;min-width:0}
  .grid2{grid-template-columns:1fr}
}
  .elo-vita-tag {
  color: #7c3aed;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2px;
}

.elo-vita-banner h3 {
  color: #4c1d95;
  margin: 6px 0 10px;
  font-size: 19px;
}

.elo-vita-banner p {
  color: #5b5270;
  font-size: 13px;
  line-height: 1.7;
  margin: 0;
  max-width: 950px;
}
  .elo-vita-banner {
  background: #f1eaff !important;
  border: 1px solid #ddd0ff !important;
  border-left: 5px solid #8b5cf6 !important;
  border-radius: 14px !important;
  padding: 20px 25px !important;
  margin: 12px 0 20px !important;
  text-align: center;
  box-shadow: 0 3px 12px rgba(139, 92, 246, 0.08);
}
`;
