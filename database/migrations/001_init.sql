-- AI Job Hunter — schema inicial (MySQL 8+)

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE user_profiles (
  user_id INT UNSIGNED PRIMARY KEY,
  summary TEXT NULL,
  desired_roles JSON NULL,
  desired_techs JSON NULL,
  locations JSON NULL,
  work_modes JSON NULL,
  contract_types JSON NULL,
  salary_min INT NULL,
  salary_max INT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE experiences (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  company VARCHAR(200) NOT NULL,
  role VARCHAR(200) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  description TEXT NULL,
  KEY idx_exp_user (user_id),
  CONSTRAINT fk_exp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE education (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  institution VARCHAR(200) NOT NULL,
  course VARCHAR(200) NOT NULL,
  status VARCHAR(40) NULL,
  end_date DATE NULL,
  KEY idx_edu_user (user_id),
  CONSTRAINT fk_edu_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE projects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  techs JSON NULL,
  url VARCHAR(500) NULL,
  KEY idx_proj_user (user_id),
  CONSTRAINT fk_proj_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- level: declared (apenas declarada), practiced (praticada), proven (comprovada em experiência/projeto)
CREATE TABLE user_skills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  kind ENUM('technical','soft') NOT NULL DEFAULT 'technical',
  level ENUM('declared','practiced','proven') NOT NULL DEFAULT 'declared',
  evidence VARCHAR(500) NULL,
  UNIQUE KEY uq_user_skill (user_id, name),
  CONSTRAINT fk_skill_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE languages (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  level VARCHAR(40) NULL,
  KEY idx_lang_user (user_id),
  CONSTRAINT fk_lang_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE certifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(200) NOT NULL,
  issuer VARCHAR(200) NULL,
  issued_year SMALLINT NULL,
  KEY idx_cert_user (user_id),
  CONSTRAINT fk_cert_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE resumes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  filename VARCHAR(255) NOT NULL,
  text_content MEDIUMTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_resume_user (user_id),
  CONSTRAINT fk_resume_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Vagas são compartilhadas entre usuários; o que é pessoal fica em saved_jobs / job_analysis / applications
CREATE TABLE jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  source VARCHAR(30) NOT NULL,
  external_id VARCHAR(190) NOT NULL,
  dedupe_hash CHAR(40) NOT NULL,
  title VARCHAR(300) NOT NULL,
  company VARCHAR(200) NOT NULL,
  description MEDIUMTEXT NULL,
  url VARCHAR(1000) NOT NULL,
  location VARCHAR(255) NULL,
  work_mode ENUM('remote','hybrid','onsite') NULL,
  level ENUM('estagio','junior','pleno','senior') NULL,
  contract_type VARCHAR(60) NULL,
  posted_at DATETIME NULL,
  salary_min INT NULL,
  salary_max INT NULL,
  currency CHAR(3) NULL,
  techs JSON NULL,
  first_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_job_source_ext (source, external_id),
  UNIQUE KEY uq_job_dedupe (dedupe_hash),
  KEY idx_job_posted (posted_at),
  KEY idx_job_mode (work_mode),
  KEY idx_job_level (level),
  KEY idx_job_first_seen (first_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE job_analysis (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  profile_hash CHAR(40) NOT NULL,
  match_score TINYINT UNSIGNED NOT NULL,
  match_level VARCHAR(40) NOT NULL,
  result JSON NOT NULL,
  model VARCHAR(60) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_analysis (user_id, job_id),
  KEY idx_analysis_score (user_id, match_score),
  CONSTRAINT fk_an_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_an_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE saved_jobs (
  user_id INT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, job_id),
  CONSTRAINT fk_sj_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sj_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE applications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NULL,
  job_title VARCHAR(300) NOT NULL,
  company VARCHAR(200) NOT NULL,
  url VARCHAR(1000) NULL,
  status ENUM('interessado','salvo','quero_candidatar','candidatado','teste_tecnico','entrevista','aprovado','rejeitado','encerrado') NOT NULL DEFAULT 'interessado',
  position INT NOT NULL DEFAULT 0,
  applied_at DATE NULL,
  salary_offered INT NULL,
  notes TEXT NULL,
  contacts JSON NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_user_job (user_id, job_id),
  KEY idx_app_user_status (user_id, status),
  CONSTRAINT fk_app_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE application_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(30) NULL,
  to_status VARCHAR(30) NOT NULL,
  note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hist_app (application_id),
  CONSTRAINT fk_hist_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE interview_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id BIGINT UNSIGNED NOT NULL,
  scheduled_at DATETIME NOT NULL,
  kind VARCHAR(60) NOT NULL DEFAULT 'Entrevista',
  location VARCHAR(300) NULL,
  notes TEXT NULL,
  KEY idx_ev_app (application_id),
  KEY idx_ev_when (scheduled_at),
  CONSTRAINT fk_ev_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE reminders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  application_id BIGINT UNSIGNED NULL,
  text VARCHAR(300) NOT NULL,
  due_at DATETIME NOT NULL,
  done TINYINT(1) NOT NULL DEFAULT 0,
  notified_at DATETIME NULL,
  KEY idx_rem_user_due (user_id, done, due_at),
  CONSTRAINT fk_rem_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_rem_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE interview_preps (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  profile_hash CHAR(40) NOT NULL,
  content JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_prep (user_id, job_id),
  CONSTRAINT fk_prep_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_prep_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE study_plans (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  analyses_considered INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_plan_user (user_id),
  CONSTRAINT fk_plan_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE study_plan_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plan_id INT UNSIGNED NOT NULL,
  technology VARCHAR(80) NOT NULL,
  priority ENUM('alta','media','baixa') NOT NULL DEFAULT 'media',
  reason TEXT NULL,
  frequency INT NOT NULL DEFAULT 0,
  content JSON NULL,
  progress TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('pendente','em_andamento','concluido') NOT NULL DEFAULT 'pendente',
  started_at DATE NULL,
  target_date DATE NULL,
  KEY idx_item_plan (plan_id),
  CONSTRAINT fk_item_plan FOREIGN KEY (plan_id) REFERENCES study_plans(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE automation_settings (
  user_id INT UNSIGNED PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  frequency_hours SMALLINT UNSIGNED NOT NULL DEFAULT 24,
  keywords JSON NULL,
  roles JSON NULL,
  locations JSON NULL,
  work_modes JSON NULL,
  sources JSON NULL,
  min_match TINYINT UNSIGNED NOT NULL DEFAULT 60,
  max_analyze SMALLINT UNSIGNED NOT NULL DEFAULT 10,
  notify_telegram TINYINT(1) NOT NULL DEFAULT 1,
  notify_min_match TINYINT UNSIGNED NOT NULL DEFAULT 80,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_auto_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE automation_runs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  trigger_type ENUM('manual','schedule') NOT NULL,
  status ENUM('running','success','partial','error') NOT NULL DEFAULT 'running',
  jobs_found INT NOT NULL DEFAULT 0,
  jobs_new INT NOT NULL DEFAULT 0,
  jobs_analyzed INT NOT NULL DEFAULT 0,
  notified INT NOT NULL DEFAULT 0,
  errors JSON NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  KEY idx_run_user (user_id, started_at),
  CONSTRAINT fk_run_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- dedupe_key único por usuário => impede notificação repetida (idempotência)
CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  job_id BIGINT UNSIGNED NULL,
  dedupe_key VARCHAR(120) NOT NULL,
  telegram_status ENUM('none','pending','sent','failed') NOT NULL DEFAULT 'none',
  telegram_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  telegram_error VARCHAR(300) NULL,
  sent_at DATETIME NULL,
  read_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_dedupe (user_id, dedupe_key),
  KEY idx_notif_user (user_id, created_at),
  KEY idx_notif_tg (telegram_status),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE telegram_integrations (
  user_id INT UNSIGNED PRIMARY KEY,
  chat_id VARCHAR(40) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tg_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
