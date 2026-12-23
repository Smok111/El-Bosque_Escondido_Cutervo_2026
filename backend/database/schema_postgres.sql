-- Esquema de El Bosque Escondido Cutervo (PostgreSQL).

-- ===================== Tablas base =====================

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL
);

INSERT INTO roles (id, name) VALUES
  (1, 'Administrador'),
  (2, 'Mesero'),
  (3, 'Cajero'),
  (4, 'Cocinero / Chef'),
  (5, 'Cliente')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    role_id INTEGER REFERENCES roles(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(30),
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS menu_items (
    id SERIAL PRIMARY KEY,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2),
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    includes_entrada BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    table_number INTEGER,
    customer_name VARCHAR(100),
    status VARCHAR(50) DEFAULT 'Pendiente',
    total_amount NUMERIC(10, 2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS kitchen_alerts (
    id BIGSERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('delay', 'removed')),
    item_name VARCHAR(150),
    minutes INTEGER,
    message VARCHAR(200),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kitchen_alerts_waiter_id ON kitchen_alerts(waiter_id, id DESC);

CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    cashier_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    payment_method VARCHAR(50) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'Completado',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reservations (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(150),
    reservation_date DATE NOT NULL,
    reservation_time VARCHAR(20) NOT NULL,
    guests_count INTEGER NOT NULL,
    notes TEXT,
    status VARCHAR(50) DEFAULT 'Confirmada',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS restaurant_reviews (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL CHECK (char_length(comment) BETWEEN 10 AND 500),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE restaurant_reviews ADD COLUMN IF NOT EXISTS photo_jpeg BYTEA CHECK (octet_length(photo_jpeg) BETWEEN 1 AND 524288);
ALTER TABLE restaurant_reviews ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_restaurant_reviews_recent ON restaurant_reviews(updated_at DESC, id DESC);

-- Migraciones idempotentes para bases de datos ya existentes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(100);
ALTER TABLE menu_items ALTER COLUMN image_url TYPE TEXT;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_reservations_user_id ON reservations(user_id);
CREATE INDEX IF NOT EXISTS idx_reservations_email ON reservations(email);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'menu_items' AND column_name = 'includes_entrada'
    ) THEN
        ALTER TABLE menu_items ADD COLUMN includes_entrada BOOLEAN DEFAULT TRUE;
        UPDATE menu_items SET includes_entrada = FALSE WHERE category_id IN (2, 7);
    END IF;
END $$;

-- Menú Diario Configurable (pizarra del día)
-- entradas y platos se guardan como JSON para conservar el formato que consume el frontend
CREATE TABLE IF NOT EXISTS daily_menus (
    id SERIAL PRIMARY KEY,
    fecha VARCHAR(10) NOT NULL UNIQUE,
    activo BOOLEAN DEFAULT TRUE,
    precio_menu NUMERIC(10, 2) DEFAULT 10.00,
    entradas TEXT DEFAULT '[]',
    platos TEXT DEFAULT '[]',
    notas TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Clientes para facturación
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    dni VARCHAR(15),
    ruc VARCHAR(20),
    direccion VARCHAR(200),
    telefono VARCHAR(30),
    email VARCHAR(150),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comprobantes de venta (factura / boleta)
CREATE TABLE IF NOT EXISTS ventas (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL,
    serie VARCHAR(10) NOT NULL,
    numero VARCHAR(20) NOT NULL,
    cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
    cliente_nombre VARCHAR(150),
    cliente_documento VARCHAR(20),
    direccion VARCHAR(200),
    subtotal NUMERIC(10, 2) NOT NULL,
    igv NUMERIC(10, 2) NOT NULL,
    total NUMERIC(10, 2) NOT NULL,
    metodo_pago VARCHAR(50),
    fecha DATE,
    estado VARCHAR(20) DEFAULT 'Emitida',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE SEQUENCE IF NOT EXISTS boleta_simple_numero_seq;

-- Detalle de cada comprobante
CREATE TABLE IF NOT EXISTS venta_items (
    id SERIAL PRIMARY KEY,
    venta_id INTEGER REFERENCES ventas(id) ON DELETE CASCADE,
    producto_id INTEGER,
    nombre VARCHAR(150) NOT NULL,
    cantidad INTEGER NOT NULL,
    precio_unitario NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL
);

-- ===================== Datos iniciales =====================

CREATE TABLE IF NOT EXISTS cash_shifts (
    id BIGSERIAL PRIMARY KEY,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    opened_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    opening_cash NUMERIC(12, 2) NOT NULL CHECK (opening_cash >= 0),
    closed_at TIMESTAMPTZ,
    closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    counted_cash NUMERIC(12, 2) CHECK (counted_cash >= 0),
    expected_cash_at_close NUMERIC(12, 2),
    closing_note VARCHAR(300) NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_shifts_single_open ON cash_shifts ((TRUE)) WHERE closed_at IS NULL;
ALTER TABLE cash_shifts ENABLE ROW LEVEL SECURITY;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS cash_shift_id BIGINT REFERENCES cash_shifts(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_payments_cash_shift ON payments (cash_shift_id) WHERE cash_shift_id IS NOT NULL;

ALTER TABLE ventas ADD COLUMN IF NOT EXISTS payment_id INTEGER REFERENCES payments(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_payment ON ventas (payment_id) WHERE payment_id IS NOT NULL;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS request_id VARCHAR(80);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_request ON ventas (request_id) WHERE request_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS venta_payments (
    id BIGSERIAL PRIMARY KEY,
    venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE RESTRICT,
    cash_shift_id BIGINT NOT NULL REFERENCES cash_shifts(id) ON DELETE RESTRICT,
    payment_method VARCHAR(50) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0)
);
CREATE INDEX IF NOT EXISTS idx_venta_payments_cash_shift ON venta_payments (cash_shift_id);
ALTER TABLE venta_payments ENABLE ROW LEVEL SECURITY;

-- Cliente genérico para ventas de mostrador.
INSERT INTO clientes (id, nombre, dni) VALUES
(1, 'Clientes Varios / Mostrador', '00000000')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS catalog_migrations (name TEXT PRIMARY KEY);

ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE menu_items ALTER COLUMN price DROP NOT NULL;
ALTER TABLE menu_items ALTER COLUMN includes_entrada SET DEFAULT FALSE;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_categories_name ON categories (name) WHERE archived_at IS NULL;

DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_a_la_carta') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    -- Retirar los productos del cat?logo anterior sin romper los pedidos hist?ricos.
    UPDATE menu_items AS m
    SET archived_at = CURRENT_TIMESTAMP, is_available = FALSE
    FROM (VALUES
        (1, 'Costilla Dorada (Menú)'),
        (1, 'Pavita (Menú)'),
        (1, 'Seco a la Norteña de Pollo (Menú)'),
        (1, 'Pescado Frito (Menú)'),
        (2, 'Sopa del Día'),
        (2, 'Papa a la Huancaína'),
        (3, 'Filete d'' Tilapia'),
        (3, 'Chicharrón d'' Pota'),
        (3, 'Trucha Frita'),
        (3, 'Chicharrón d'' Pescado'),
        (3, 'Arroz c/ Mariscos'),
        (3, 'Ceviche Simple'),
        (3, 'Ceviche Mixto'),
        (3, 'Dúo Marino'),
        (3, 'Trío Marino'),
        (3, 'Frito c/ Ceviche'),
        (3, 'Leche d'' Tigre'),
        (4, 'Pollo Frito'),
        (4, 'Alita Broster'),
        (4, 'Pechuga a la Plancha'),
        (4, 'Milanesa d'' Pollo'),
        (4, 'Chuleta d'' Chancho'),
        (4, 'Lomo Saltado'),
        (4, 'Chicharrón Pollo'),
        (5, 'Chaufa Pollo'),
        (5, 'Chaufa Carne'),
        (5, 'Chaufa Mixto'),
        (6, 'Parrilla Simple'),
        (6, 'Parrilla Mixta'),
        (6, 'Parrilla a lo Pobre'),
        (7, 'Chicha Morada Tradicional (Jarra)'),
        (7, 'Gaseosa / Refresco Personal'),
        (7, 'Inca Kola Gordita (625 ml)'),
        (7, 'Inca Kola 1 Litro'),
        (7, 'Inca Kola 1.5 Litros'),
        (7, 'Inca Kola 2 Litros'),
        (7, 'Inca Kola 3 Litros'),
        (7, 'Coca-Cola 1 Litro'),
        (7, 'Coca-Cola 1.5 Litros'),
        (7, 'Coca-Cola 2 Litros'),
        (7, 'Coca-Cola 3 Litros'),
        (7, 'Agua San Luis Sin Gas (625 ml)'),
        (7, 'Agua San Luis Con Gas (625 ml)'),
        (7, 'Agua San Luis 2.5 Litros'),
        (7, 'Agua Cielo Sin Gas (625 ml)'),
        (7, 'Agua Cielo Con Gas (625 ml)'),
        (7, 'Agua Cielo 1 Litro'),
        (7, 'Agua San Mateo Sin Gas (600 ml)'),
        (7, 'Agua San Mateo Con Gas (600 ml)'),
        (7, 'Agua Mineral Socosani (500 ml)'),
        (7, 'Jugo de Papaya'),
        (7, 'Jugo de Piña'),
        (7, 'Jugo Surtido'),
        (7, 'Jugo Especial'),
        (7, 'Jugo de Fresa c/ Leche'),
        (7, 'Jugo de Naranja Natural'),
        (8, 'Alitas BBQ'),
        (8, 'Alitas a la Maracuyá'),
        (8, 'Alitas Picantes'),
        (8, 'Alitas Broster (Noche)'),
        (4, 'Pollo Broaster'),
        (4, 'Saltadito de Pollo'),
        (9, 'Desayuno Lomo al Jugo'),
        (9, 'Desayuno Pescado Frito'),
        (9, 'Sándwich de Pollo Deshilachado'),
        (9, 'Sándwich de Chicharrón'),
        (9, 'Sándwich de Lomo al Jugo'),
        (9, 'Sándwich Mixto (Jamón y Queso)'),
        (9, 'Sándwich Triple Clásico'),
        (9, 'Café Pasado / c/ Leche')
    ) AS legacy(category_id, name)
    WHERE m.category_id = legacy.category_id AND m.name = legacy.name AND m.archived_at IS NULL;

    UPDATE menu_items AS m
    SET archived_at = CURRENT_TIMESTAMP, is_available = FALSE
    FROM categories AS c
    WHERE m.category_id = c.id AND m.archived_at IS NULL
      AND c.name IN ('Menú del Día (Inc. Entrada)', 'Menú de Noche (Alitas)');

    UPDATE categories AS c
    SET archived_at = CURRENT_TIMESTAMP
    WHERE c.archived_at IS NULL
      AND (c.id, c.name) IN (
          (1, 'Menú del Día (Inc. Entrada)'), (2, 'Entradas'), (3, 'Pescados y Mariscos'),
          (4, 'Pollos y Carnes'), (5, 'Chaufas'), (6, 'Parrillas'), (7, 'Bebidas'),
          (8, 'Menú de Noche (Alitas)'), (9, 'Desayunos y Sándwiches')
      )
      AND NOT EXISTS (SELECT 1 FROM menu_items AS m WHERE m.category_id = c.id AND m.archived_at IS NULL);

    PERFORM setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1));
    INSERT INTO categories (name) VALUES ('A la carta') ON CONFLICT DO NOTHING;
END $$;

-- Actualizar las cuentas iniciales existentes conservando sus contraseñas y relaciones.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM (VALUES (1, 1, 'admin'), (2, 2, 'mesero'), (3, 3, 'cajero'), (4, 4, 'cocina')) AS staff(id, role_id, username)
        JOIN users AS previous ON previous.id = staff.id AND previous.role_id = staff.role_id
            AND lower(previous.email) = staff.username || '@bosqueescondido.example'
        JOIN users AS current ON current.id <> previous.id
            AND lower(current.email) = staff.username || '@bosqueescondido.pe'
    ) THEN
        RAISE EXCEPTION 'Un correo del personal ya pertenece a otra cuenta. Revisa los usuarios antes de actualizar.';
    END IF;

    UPDATE users AS u
    SET email = staff.username || '@bosqueescondido.pe'
    FROM (VALUES (1, 1, 'admin'), (2, 2, 'mesero'), (3, 3, 'cajero'), (4, 4, 'cocina')) AS staff(id, role_id, username)
    WHERE u.id = staff.id AND u.role_id = staff.role_id
      AND lower(u.email) = staff.username || '@bosqueescondido.example';
END $$;

-- Cuentas iniciales del restaurante.
-- La contraseña inicial es un marcador: el backend genera una contraseña
-- aleatoria fuerte en el primer arranque y la muestra en los logs de Render.
INSERT INTO users (id, role_id, name, email, password_hash) VALUES
(1, 1, 'Administrador General', 'admin@bosqueescondido.pe', '__ROTATE_ON_START__'),
(2, 2, 'Juan Pérez (Mesero)', 'mesero@bosqueescondido.pe', '__ROTATE_ON_START__'),
(3, 3, 'Carlos Morales (Cajero)', 'cajero@bosqueescondido.pe', '__ROTATE_ON_START__'),
(4, 4, 'Doña Rosa (Cocinera Chef)', 'cocina@bosqueescondido.pe', '__ROTATE_ON_START__')
ON CONFLICT (id) DO NOTHING;

-- ===================== Sincronizar secuencias =====================

SELECT setval(pg_get_serial_sequence('roles', 'id'),       COALESCE((SELECT MAX(id) FROM roles), 1));
SELECT setval(pg_get_serial_sequence('users', 'id'),       COALESCE((SELECT MAX(id) FROM users), 1));
SELECT setval(pg_get_serial_sequence('categories', 'id'),  COALESCE((SELECT MAX(id) FROM categories), 1));
SELECT setval(pg_get_serial_sequence('menu_items', 'id'),  COALESCE((SELECT MAX(id) FROM menu_items), 1));
SELECT setval(pg_get_serial_sequence('clientes', 'id'),    COALESCE((SELECT MAX(id) FROM clientes), 1));
SELECT setval(pg_get_serial_sequence('orders', 'id'),      COALESCE((SELECT MAX(id) FROM orders), 1));
SELECT setval(pg_get_serial_sequence('order_items', 'id'), COALESCE((SELECT MAX(id) FROM order_items), 1));
SELECT setval(pg_get_serial_sequence('payments', 'id'),    COALESCE((SELECT MAX(id) FROM payments), 1));
SELECT setval(pg_get_serial_sequence('reservations', 'id'),COALESCE((SELECT MAX(id) FROM reservations), 1));
SELECT setval(pg_get_serial_sequence('daily_menus', 'id'), COALESCE((SELECT MAX(id) FROM daily_menus), 1));
SELECT setval(pg_get_serial_sequence('ventas', 'id'),      COALESCE((SELECT MAX(id) FROM ventas), 1));
SELECT setval(pg_get_serial_sequence('venta_items', 'id'), COALESCE((SELECT MAX(id) FROM venta_items), 1));

-- Cargar las fotos de la cocina de Cutervo una sola vez. El administrador
-- confirma el precio y puede editar o retirar cada plato desde la carta.
DO $$
DECLARE
    carta_id INTEGER;
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_platos_fotografiados') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT id INTO carta_id FROM categories WHERE name = 'A la carta' AND archived_at IS NULL;
    IF carta_id IS NULL THEN
        INSERT INTO categories (name) VALUES ('A la carta') RETURNING id INTO carta_id;
    END IF;

    INSERT INTO menu_items (category_id, name, image_url, price)
    SELECT carta_id, foto.nombre, '/images/cocina-real/' || foto.archivo, NULL
    FROM (VALUES
        ('Caldo con pollo y fideos', 'caldos-en-la-terraza.webp'),
        ('Pescado con arroz', 'pescado-con-arroz.webp'),
        ('Cuy dorado con arroz', 'cuy-dorado-con-arroz.webp'),
        ('Cuy entero con envueltos', 'cuy-entero-con-envueltos.webp'),
        ('Cerdo dorado', 'cerdo-dorado.webp'),
        ('Chicharrón con guarnición', 'chicharron-con-guarnicion.webp'),
        ('Surtido de carnes', 'surtido-de-carnes.webp'),
        ('Platos para compartir', 'platos-para-compartir.webp'),
        ('Envueltos en panca', 'envueltos-en-panca.webp'),
        ('Frituras de la casa', 'frituras-de-la-casa.webp'),
        ('Bocaditos dorados', 'bocaditos-dorados.webp'),
        ('Guarnición con queso', 'guarnicion-con-queso.webp')
    ) AS foto(nombre, archivo)
    WHERE NOT EXISTS (
        SELECT 1 FROM menu_items m WHERE m.archived_at IS NULL
          AND (lower(m.name) = lower(foto.nombre) OR m.image_url = '/images/cocina-real/' || foto.archivo)
    );
END $$;

-- Nombres confirmados por el restaurante y nuevas especialidades de Cutervo.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_tamales_postres_bebidas') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    INSERT INTO categories (name) VALUES ('A la carta'), ('Postres'), ('Bebidas') ON CONFLICT DO NOTHING;

    UPDATE menu_items AS m
    SET name = cambio.nombre,
        category_id = CASE WHEN cambio.nombre = 'Buñuelos con miel y quesillo'
            THEN (SELECT id FROM categories WHERE name = 'Postres' AND archived_at IS NULL)
            ELSE m.category_id END
    FROM (VALUES
        ('Envueltos en panca', 'Tamales'),
        ('Cuy entero con envueltos', 'Cuy entero con tamales'),
        ('Guarnición con queso', 'Buñuelos con miel y quesillo')
    ) AS cambio(anterior, nombre)
    WHERE m.name = cambio.anterior AND m.archived_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM menu_items otro WHERE otro.archived_at IS NULL AND lower(otro.name) = lower(cambio.nombre));

    INSERT INTO menu_items (category_id, name, description, image_url)
    SELECT c.id, producto.nombre, producto.descripcion, '/images/cocina-real/' || producto.foto
    FROM (VALUES
        ('A la carta', 'Caldo verde', NULL, NULL),
        ('A la carta', 'Humitas', NULL, NULL),
        ('A la carta', 'Tamales', NULL, 'envueltos-en-panca.webp'),
        ('Postres', 'Buñuelos con miel y quesillo', NULL, 'guarnicion-con-queso.webp'),
        ('Bebidas', 'Chicha morada', NULL, 'chicha-morada.webp'),
        ('Bebidas', 'Coca-Cola', 'Gaseosa', 'coca-cola.webp'),
        ('Bebidas', 'Inca Kola', 'Gaseosa', 'inca-kola.webp'),
        ('Bebidas', 'Fanta', 'Gaseosa', NULL),
        ('Bebidas', 'Pilsen', 'Cerveza', 'pilsen.webp'),
        ('Bebidas', 'Cusqueña Negra', 'Cerveza', NULL),
        ('Bebidas', 'Cusqueña Trigo', 'Cerveza', NULL)
    ) AS producto(categoria, nombre, descripcion, foto)
    JOIN categories c ON c.name = producto.categoria AND c.archived_at IS NULL
    WHERE NOT EXISTS (
        SELECT 1 FROM menu_items m WHERE m.archived_at IS NULL AND lower(m.name) = lower(producto.nombre)
    );
END $$;

-- Cortesía de la casa e imágenes para las bebidas que seguían sin foto.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_cachadita_y_fotos_bebidas') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    INSERT INTO categories (name) VALUES ('Bebidas') ON CONFLICT DO NOTHING;

    UPDATE menu_items AS m
    SET image_url = '/images/bebidas/' || foto.archivo
    FROM (VALUES
        ('Fanta', 'fanta.webp'),
        ('Cusqueña Negra', 'cusquena-negra.webp'),
        ('Cusqueña Trigo', 'cusquena-trigo.webp')
    ) AS foto(nombre, archivo)
    WHERE m.archived_at IS NULL AND lower(m.name) = lower(foto.nombre)
      AND COALESCE(btrim(m.image_url), '') = '';

    INSERT INTO menu_items (category_id, name, description, price, image_url)
    SELECT c.id, 'Cachadita de cogollo', 'Un trago corto de aguardiente de caña puro, servido en un cacho de toro.', 0,
           '/images/bebidas/cachadita-de-cogollo.webp'
    FROM categories c
    WHERE c.name = 'Bebidas' AND c.archived_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM menu_items m WHERE m.archived_at IS NULL AND lower(m.name) = 'cachadita de cogollo'
      );
END $$;

-- Presentaciones de gaseosas y fotos de la carta de bebidas.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_presentaciones_gaseosas') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    INSERT INTO categories (name) VALUES ('Bebidas') ON CONFLICT DO NOTHING;

    UPDATE menu_items
    SET image_url = '/images/bebidas/chicha-morada.webp'
    WHERE archived_at IS NULL AND lower(name) = 'chicha morada';

    UPDATE menu_items AS m
    SET name = marca.nombre || ' · Gordita (600 ml)',
        image_url = '/images/bebidas/' || marca.archivo
    FROM (VALUES ('Coca-Cola', 'coca-cola.webp'), ('Inca Kola', 'inca-kola.webp')) AS marca(nombre, archivo)
    WHERE m.archived_at IS NULL AND lower(m.name) = lower(marca.nombre)
      AND NOT EXISTS (
          SELECT 1 FROM menu_items otro
          WHERE otro.archived_at IS NULL AND lower(otro.name) = lower(marca.nombre || ' · Gordita (600 ml)')
      );

    INSERT INTO menu_items (category_id, name, description, image_url)
    SELECT c.id, marca.nombre || ' · ' || volumen.nombre, 'Gaseosa', '/images/bebidas/' || marca.archivo
    FROM (VALUES ('Coca-Cola', 'coca-cola.webp'), ('Inca Kola', 'inca-kola.webp')) AS marca(nombre, archivo)
    CROSS JOIN (VALUES ('Gordita (600 ml)'), ('1 litro'), ('1.5 litros'), ('2 litros'), ('3 litros')) AS volumen(nombre)
    JOIN categories c ON c.name = 'Bebidas' AND c.archived_at IS NULL
    WHERE NOT EXISTS (
        SELECT 1 FROM menu_items m
        WHERE m.archived_at IS NULL AND lower(m.name) = lower(marca.nombre || ' · ' || volumen.nombre)
    );
END $$;

-- Gordita y 600 ml son dos presentaciones distintas de Inca Kola.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_corrige_gordita') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    UPDATE menu_items AS m
    SET name = cambio.correcto
    FROM (VALUES
        ('Coca-Cola · Gordita (600 ml)', 'Coca-Cola · 600 ml'),
        ('Inca Kola · Gordita (600 ml)', 'Inca Kola · Gordita')
    ) AS cambio(anterior, correcto)
    WHERE m.archived_at IS NULL AND m.name = cambio.anterior
      AND NOT EXISTS (
          SELECT 1 FROM menu_items existente
          WHERE existente.archived_at IS NULL AND lower(existente.name) = lower(cambio.correcto)
      );

    UPDATE menu_items
    SET archived_at = CURRENT_TIMESTAMP, is_available = FALSE
    WHERE archived_at IS NULL AND name IN ('Coca-Cola · Gordita (600 ml)', 'Inca Kola · Gordita (600 ml)');

    INSERT INTO menu_items (category_id, name, description, image_url)
    SELECT c.id, 'Inca Kola · 600 ml', 'Gaseosa', '/images/bebidas/inca-kola.webp'
    FROM categories c
    WHERE c.name = 'Bebidas' AND c.archived_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM menu_items m
          WHERE m.archived_at IS NULL AND lower(m.name) = 'inca kola · 600 ml'
      );
END $$;

-- Foto de Pilsen para la carta de bebidas.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_foto_pilsen') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    UPDATE menu_items
    SET image_url = '/images/bebidas/pilsen.webp'
    WHERE archived_at IS NULL AND lower(name) = 'pilsen'
      AND COALESCE(btrim(image_url), '') IN ('', '/images/cocina-real/pilsen.webp');
END $$;

-- Ilustraciones de los platos que seguían sin imagen.
DO $$
BEGIN
    INSERT INTO catalog_migrations (name) VALUES ('cutervo_imagenes_caldo_verde_humitas') ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    UPDATE menu_items AS m
    SET image_url = foto.ruta
    FROM (VALUES
        ('caldo verde', '/images/caldo-verde.webp'),
        ('humitas', '/images/humitas.webp')
    ) AS foto(nombre, ruta)
    WHERE m.archived_at IS NULL AND lower(m.name) = foto.nombre
      AND COALESCE(btrim(m.image_url), '') = '';
END $$;
