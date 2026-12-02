import { pool } from '../config/database.js';

const PROJECT_COLUMNS = `
  p.id,
  p.name,
  p.slug,
  p.description,
  p.environment,
  p.owner_team,
  p.status,
  p.created_at,
  p.updated_at
`;

export const ProjectModel = {
  async findAll({ environment, search } = {}) {
    const conditions = [];
    const values = [];

    if (environment && environment !== 'all') {
      values.push(environment);
      conditions.push(`p.environment = $${values.length}`);
    }

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      conditions.push(`(p.name ILIKE $${values.length} OR p.owner_team ILIKE $${values.length} OR p.slug ILIKE $${values.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT ${PROJECT_COLUMNS},
              COUNT(s.id)::int AS service_count
       FROM projects p
       LEFT JOIN monitored_services s ON s.project_id = p.id
       ${whereClause}
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      values
    );

    return result.rows;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT ${PROJECT_COLUMNS},
              COUNT(s.id)::int AS service_count
       FROM projects p
       LEFT JOIN monitored_services s ON s.project_id = p.id
       WHERE p.id = $1
       GROUP BY p.id`,
      [id]
    );
    return result.rows[0] || null;
  },

  async create({ name, slug, description = '', environment = 'production', ownerTeam, status = 'healthy' }) {
    const result = await pool.query(
      `INSERT INTO projects (name, slug, description, environment, owner_team, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, slug, description, environment, owner_team, status, created_at, updated_at, 0::int AS service_count`,
      [name, slug, description, environment, ownerTeam, status]
    );
    return result.rows[0];
  },

  async update(id, fields) {
    const allowedMap = {
      name: 'name',
      slug: 'slug',
      description: 'description',
      environment: 'environment',
      ownerTeam: 'owner_team',
      status: 'status',
    };

    const sets = [];
    const values = [];

    for (const [key, column] of Object.entries(allowedMap)) {
      if (fields[key] !== undefined) {
        values.push(fields[key]);
        sets.push(`${column} = $${values.length}`);
      }
    }

    if (sets.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    sets.push('updated_at = NOW()');

    const result = await pool.query(
      `UPDATE projects
       SET ${sets.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, name, slug, description, environment, owner_team, status, created_at, updated_at`,
      values
    );

    return result.rows[0] || null;
  },

  async remove(id) {
    const result = await pool.query(
      `DELETE FROM projects WHERE id = $1 RETURNING id, name, slug`,
      [id]
    );
    return result.rows[0] || null;
  },
};
