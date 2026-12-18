
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
app.use(cors());
app.use(express.json());

const port = process.env.PORT || 3001;

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: false }
});

// Rota inicial
app.get('/', (req, res) => {
  res.send('API no ar');
});

// Verificar conexão com o banco
app.get('/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false });
  }
});

// Escolas
app.get('/escolas', async (req, res) => {
  try {
    const ano = req.query.ano === '2022' ? '2022' : '2023';
    const tabela = `defaultdb.unidades_ensino_municipal_${ano}`;
    const { rpa, q } = req.query;

    const where = [];
    const params = [];

    if (rpa && rpa !== 'todas') {
      where.push('rpa = ?');
      params.push(Number(rpa));
    }

    if (q && q.trim() !== '') {
      where.push('(escola LIKE ? OR bairro LIKE ?)');
      const termo = `%${q.trim()}%`;
      params.push(termo, termo);
    }

    const sql = `
      SELECT *
      FROM ${tabela}
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY rpa, escola
    `;

    const [rows] = await db.query(sql, params);
    res.json(rows);

  } catch (err) {
    console.error('Erro em /escolas:', err);
    res.status(500).json({ error: 'Erro ao consultar escolas' });
  }
});

// Unidades de saúde
app.get('/saude', async (req, res) => {
  try {
    const { rpa, q } = req.query;

    const where = [];
    const params = [];

    if (rpa && rpa !== 'todas') {
      where.push('rpa = ?');
      params.push(Number(rpa));
    }

    if (q && q.trim() !== '') {
      where.push('(nome_oficial LIKE ? OR bairro LIKE ? OR tipo_unidade LIKE ?)');
      const termo = `%${q.trim()}%`;
      params.push(termo, termo, termo);
    }

    const sql = `
      SELECT *
      FROM defaultdb.rede_atencao_saude_recife
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY rpa, nome_oficial
    `;

    const [rows] = await db.query(sql, params);
    res.json(rows);

  } catch (err) {
    console.error('Erro em /saude:', err);
    res.status(500).json({ error: 'Erro ao consultar saúde' });
  }
});

// CRAS
app.get('/cras', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT *
      FROM censo_suas_2024.censo_suas_2024_cras_dados_gerais
    `);

    res.json(rows);

  } catch (err) {
    console.error('Erro em /cras:', err);
    res.status(500).json({ error: 'Erro ao consultar CRAS' });
  }
});

// Limites geográficos das RPAs do Recife
app.get('/rpas', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT crpaaacodi, geom_geojson
      FROM gestao_integrada.limites_por_rpa_2023
      WHERE geom_geojson IS NOT NULL
    `);

    const features = [];

    rows.forEach((row) => {
      const geo = typeof row.geom_geojson === 'string'
        ? JSON.parse(row.geom_geojson)
        : row.geom_geojson;

      if (geo.type === 'FeatureCollection') {
        geo.features.forEach((feature) => {
          features.push({
            ...feature,
            properties: {
              ...(feature.properties || {}),
              rpa: Number(row.crpaaacodi)
            }
          });
        });
      } else if (geo.type === 'Feature') {
        features.push({
          ...geo,
          properties: {
            ...(geo.properties || {}),
            rpa: Number(row.crpaaacodi)
          }
        });
      } else {
        features.push({
          type: 'Feature',
          properties: {
            rpa: Number(row.crpaaacodi)
          },
          geometry: geo
        });
      }
    });

    res.json({
      type: 'FeatureCollection',
      features
    });

  } catch (err) {
    console.error('Erro em /rpas:', err);
    res.status(500).json({
      error: 'Erro ao carregar os limites das RPAs'
    });
  }
});

// INICIALIZAÇÃO DO SERVIDOR — DEVE FICAR NO FINAL
app.listen(port, '0.0.0.0', () => {
  console.log(`Rodando na porta ${port}`);
});
