-- schema_postgres.sql - Sabor Chugurano (compatible con Supabase / PostgreSQL)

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
    price NUMERIC(10, 2) NOT NULL,
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    includes_entrada BOOLEAN DEFAULT TRUE,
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

-- Clientes por defecto
INSERT INTO clientes (id, nombre, dni, direccion, telefono) VALUES
(1, 'Clientes Varios / Mostrador', '00000000', 'Chugur / Lima', ''),
(2, 'Juan Carlos Mendoza', '47589632', 'Av. Las Palmeras 340', '987654321')
ON CONFLICT (id) DO NOTHING;

INSERT INTO clientes (id, nombre, ruc, direccion, telefono) VALUES
(3, 'Inversiones Chugur SAC', '20601234567', 'Jr. Comercio 512, Lima', '945123789')
ON CONFLICT (id) DO NOTHING;

-- Categorías de Sabor Chugurano
INSERT INTO categories (id, name) VALUES
(1, 'Menú del Día (Inc. Entrada)'),
(2, 'Entradas'),
(3, 'Pescados y Mariscos'),
(4, 'Pollos y Carnes'),
(5, 'Chaufas'),
(6, 'Parrillas'),
(7, 'Bebidas'),
(8, 'Menú de Noche (Alitas)'),
(9, 'Desayunos y Sándwiches')
ON CONFLICT (id) DO NOTHING;

-- Platos de Sabor Chugurano
INSERT INTO menu_items (id, category_id, name, description, price, image_url, is_available) VALUES
(1, 1, 'Costilla Dorada (Menú)', 'Jugosa costilla de cerdo dorada al punto, con arroz graneado y ensalada fresca. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/costilla_dorada.jpg', TRUE),
(2, 1, 'Pavita (Menú)', 'Tierna pavita dorada con aderezo casero chugurano, arroz y ensalada. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/pavita_dorada.jpg', TRUE),
(3, 1, 'Seco a la Norteña de Pollo (Menú)', 'Guiso norteño tradicional de pollo al culantro y chicha de jora, con frejoles y arroz. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/seco_pollo.jpg', TRUE),
(4, 1, 'Pescado Frito (Menú)', 'Filete de pescado crocante servido con arroz, yucas doradas y zarza criolla. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/pescado_frito.jpg', TRUE),
(5, 2, 'Sopa del Día', 'Reconfortante caldo casero con fideos, verduras selectas y hierbas andinas aromáticas. (Incluida con el Menú del Día o a la carta).', 6.00, '/images/sopa_del_dia.jpg', TRUE),
(6, 2, 'Papa a la Huancaína', 'Rodajas de papa sancochada bañadas en cremosa salsa huancaína tradicional, huevo duro y aceituna. (Incluida con el Menú del Día o a la carta).', 8.00, '/images/papa_huancaina.jpg', TRUE),
(7, 3, 'Filete d'' Tilapia', 'Filete de tilapia fresca a la plancha con arroz blanco, guarnición de papas o yucas y ensalada fresca.', 13.00, '/images/pescado_frito.jpg', TRUE),
(8, 3, 'Chicharrón d'' Pota', 'Trozos crocantes de pota marina en tempura criolla, acompañados de yucas fritas, salsa tártara y zarza de cebolla roja.', 14.00, '/images/chicharron_pota.jpg', TRUE),
(9, 3, 'Trucha Frita', 'Trucha entera dorada al punto crocante con papas doradas, arroz blanco y zarza criolla con limón norteño.', 20.00, '/images/trucha_frita.jpg', TRUE),
(10, 3, 'Chicharrón d'' Pescado', 'Dados de pescado fresco rebozados y fritos al punto crujiente, servidos con yucas y salsa tártara.', 25.00, '/images/chicharron_pescado.jpg', TRUE),
(11, 3, 'Arroz c/ Mariscos', 'Arroz criollo flameado al wok con mixtura de mariscos frescos, ají panca, pisco y culantro, con toque de queso.', 25.00, '/images/arroz_mariscos.png', TRUE),
(12, 3, 'Ceviche Simple', 'Pescado fresco del día marinado al instante en puro limón norteño, ají limo, cebolla roja, camote glaseado y choclo.', 25.00, '/images/ceviche_hero.png', TRUE),
(13, 3, 'Ceviche Mixto', 'Pescado fresco y mixtura marina selecta marinados con ají limo, camote glaseado, choclo y canchita.', 30.00, '/images/ceviche_mixto.jpg', TRUE),
(14, 3, 'Dúo Marino', 'Ceviche fresco tradicional acompañado de crujiente chicharrón de pescado o pota.', 29.00, '/images/chicharron_pescado.jpg', TRUE),
(15, 3, 'Trío Marino', 'Festín marino completo: Ceviche clásico + Arroz con mariscos flameado + Chicharrón de pescado crocante.', 35.00, '/images/trio_marino.jpg', TRUE),
(16, 3, 'Frito c/ Ceviche', 'Filete de pescado crocante servido con porción de ceviche fresco norteño y camote.', 15.00, '/images/pescado_frito.jpg', TRUE),
(17, 3, 'Leche d'' Tigre', 'Copa de concentrado marino cítrico y picante con trozos de pescado, canchita serrana y chicharrón.', 15.00, '/images/ceviche_mixto.jpg', TRUE),
(18, 4, 'Pollo Frito', 'Presa crujiente de pollo dorado con finas especias secretas, papas fritas y ensalada fresca.', 13.00, '/images/pavita_dorada.jpg', TRUE),
(19, 4, 'Alita Broster', 'Porción de alitas crocantes estilo broaster con papas fritas artesanales y cremas caseras.', 13.00, '/images/pavita_dorada.jpg', TRUE),
(20, 4, 'Pechuga a la Plancha', 'Filete de pechuga de pollo marinada y sellada a la plancha con papas fritas y ensalada fresca.', 13.00, '/images/pavita_dorada.jpg', TRUE),
(21, 4, 'Milanesa d'' Pollo', 'Pechuga apanada dorada y crujiente servida con papas fritas y arroz blanco bien graneado.', 18.00, '/images/pavita_dorada.jpg', TRUE),
(22, 4, 'Chuleta d'' Chancho', 'Jugosa chuleta de cerdo a la plancha/parrilla con papas doradas, arroz y ensalada mixta.', 20.00, '/images/costilla_dorada.jpg', TRUE),
(23, 4, 'Lomo Saltado', 'Trozos de lomo fino salteados al wok con cebolla, tomate, ají amarillo y culantro, con papas fritas y arroz.', 25.00, '/images/lomo_saltado.png', TRUE),
(24, 4, 'Chicharrón Pollo', 'Trocitos jugosos de pollo marinados al limón y especias, fritos crocantes con papas fritas y salsas.', 18.00, '/images/pavita_dorada.jpg', TRUE),
(25, 5, 'Chaufa Pollo', 'Arroz al wok flameado con dados de pechuga de pollo, cebollita china fresca, huevo revuelto y aceite de ajonjolí.', 14.00, '/images/arroz_mariscos.png', TRUE),
(26, 5, 'Chaufa Carne', 'Arroz salteado con lomo de res tierno, cebollita china y salsa de soya al estilo chifa tradicional.', 18.00, '/images/lomo_saltado.png', TRUE),
(27, 5, 'Chaufa Mixto', 'Arroz flameado al wok con trozos de pollo, carne de res, huevo revuelto y toques aromáticos de kion y sésamo.', 20.00, '/images/arroz_mariscos.png', TRUE),
(28, 6, 'Parrilla Simple', 'Corte tierno a las brasas sazonado con chimichurri de la casa, papas fritas y ensalada parrillera.', 20.00, '/images/lomo_saltado.png', TRUE),
(29, 6, 'Parrilla Mixta', 'Generosa combinación a la brasa con carne de res, chuleta, chorizo y pollo, con papas y cremas.', 25.00, '/images/costilla_dorada.jpg', TRUE),
(30, 6, 'Parrilla a lo Pobre', 'Carne a la parrilla montada con plátano frito dulce, dos huevos fritos a caballo, papas fritas y arroz.', 28.00, '/images/costilla_dorada.jpg', TRUE),
(31, 7, 'Chicha Morada Tradicional (Jarra)', 'Bebida ancestral peruana a base de maíz morado, piña, manzana, canela, clavo de olor y limón fresco.', 8.00, '/images/chicha_morada.png', TRUE),
(32, 7, 'Gaseosa / Refresco Personal', 'Bebida helada personal (Inca Kola / Coca Cola de 500ml).', 5.00, '/images/gaseosa_refresco.jpg', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Migración idempotente de fotos reales (solo actualiza si el plato aún conserva su imagen genérica original)
UPDATE menu_items AS m
SET image_url = v.new_url
FROM (VALUES
  (1, '/images/lomo_saltado.png', '/images/costilla_dorada.jpg'),
  (2, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (3, '/images/lomo_saltado.png', '/images/seco_pollo.jpg'),
  (4, '/images/ceviche_hero.png', '/images/pescado_frito.jpg'),
  (5, '/images/parihuela.png', '/images/sopa_del_dia.jpg'),
  (6, '/images/causa_rellena.png', '/images/papa_huancaina.jpg'),
  (7, '/images/ceviche_hero.png', '/images/pescado_frito.jpg'),
  (8, '/images/ceviche_hero.png', '/images/chicharron_pota.jpg'),
  (9, '/images/ceviche_hero.png', '/images/trucha_frita.jpg'),
  (10, '/images/ceviche_hero.png', '/images/chicharron_pescado.jpg'),
  (13, '/images/ceviche_hero.png', '/images/ceviche_mixto.jpg'),
  (14, '/images/ceviche_hero.png', '/images/chicharron_pescado.jpg'),
  (15, '/images/arroz_mariscos.png', '/images/trio_marino.jpg'),
  (16, '/images/ceviche_hero.png', '/images/pescado_frito.jpg'),
  (17, '/images/ceviche_hero.png', '/images/ceviche_mixto.jpg'),
  (18, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (19, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (20, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (21, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (22, '/images/lomo_saltado.png', '/images/costilla_dorada.jpg'),
  (24, '/images/lomo_saltado.png', '/images/pavita_dorada.jpg'),
  (29, '/images/lomo_saltado.png', '/images/costilla_dorada.jpg'),
  (30, '/images/lomo_saltado.png', '/images/costilla_dorada.jpg'),
  (32, '/images/chicha_morada.png', '/images/gaseosa_refresco.jpg')
) AS v(id, old_url, new_url)
WHERE m.id = v.id
  AND (m.image_url IS NULL OR m.image_url = '' OR m.image_url = v.old_url);

-- Sincronizar secuencia antes de agregar productos sin colisión de IDs personalizados
SELECT setval(pg_get_serial_sequence('menu_items', 'id'), COALESCE((SELECT MAX(id) FROM menu_items), 1));

-- Bebidas familiares (1L..3L), aguas peruanas, jugos, menú de noches (alitas) y desayunos/sándwiches
INSERT INTO menu_items (category_id, name, description, price, image_url, is_available, includes_entrada)
SELECT v.category_id, v.name, v.description, v.price, v.image_url, TRUE, v.includes_entrada
FROM (VALUES
  (7, 'Inca Kola Gordita (625 ml)', 'Clásica botella de vidrio Inca Kola Gordita bien helada de 625 ml.', 6.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Inca Kola 1 Litro', 'Botella de Inca Kola helada de 1 Litro, ideal para compartir en mesa.', 8.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Inca Kola 1.5 Litros', 'Botella de Inca Kola helada de 1.5 Litros (litro y medio).', 10.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Inca Kola 2 Litros', 'Botella familiar de Inca Kola helada de 2 Litros.', 13.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Inca Kola 3 Litros', 'Botella súper familiar de Inca Kola helada de 3 Litros.', 16.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Coca-Cola 1 Litro', 'Botella de Coca-Cola helada de 1 Litro, ideal para compartir en mesa.', 8.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Coca-Cola 1.5 Litros', 'Botella de Coca-Cola helada de 1.5 Litros (litro y medio).', 10.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Coca-Cola 2 Litros', 'Botella familiar de Coca-Cola helada de 2 Litros.', 13.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Coca-Cola 3 Litros', 'Botella súper familiar de Coca-Cola helada de 3 Litros.', 16.00, '/images/gaseosa_refresco.jpg', FALSE),
  (7, 'Agua San Luis Sin Gas (625 ml)', 'Agua mineral San Luis sin gas helada o al tiempo (botella personal).', 3.00, '/images/agua_sin_gas.svg', FALSE),
  (7, 'Agua San Luis Con Gas (625 ml)', 'Agua mineral San Luis con gas bien helada (botella personal).', 3.50, '/images/agua_con_gas.svg', FALSE),
  (7, 'Agua San Luis 2.5 Litros', 'Botella familiar de agua San Luis sin gas de 2.5 Litros.', 7.00, '/images/agua_sin_gas.svg', FALSE),
  (7, 'Agua Cielo Sin Gas (625 ml)', 'Agua Cielo sin gas helada o al tiempo (botella personal).', 3.00, '/images/agua_sin_gas.svg', FALSE),
  (7, 'Agua Cielo Con Gas (625 ml)', 'Agua Cielo con gas bien helada (botella personal).', 3.50, '/images/agua_con_gas.svg', FALSE),
  (7, 'Agua Cielo 1 Litro', 'Botella de agua Cielo sin gas de 1 Litro.', 4.50, '/images/agua_sin_gas.svg', FALSE),
  (7, 'Agua San Mateo Sin Gas (600 ml)', 'Agua mineral de manantial San Mateo sin gas (botella personal).', 3.50, '/images/agua_sin_gas.svg', FALSE),
  (7, 'Agua San Mateo Con Gas (600 ml)', 'Agua mineral de manantial San Mateo con gas (botella personal).', 4.00, '/images/agua_con_gas.svg', FALSE),
  (7, 'Agua Mineral Socosani (500 ml)', 'Agua mineral natural gasificada Socosani bien helada.', 4.00, '/images/agua_con_gas.svg', FALSE),
  (7, 'Jugo de Papaya', 'Jugo natural recién licuado de papaya fresca (ideal para desayuno o acompañar tus comidas).', 6.00, '/images/jugos_naturales.svg', FALSE),
  (7, 'Jugo de Piña', 'Refrescante jugo natural de piña golden recién preparado.', 6.00, '/images/jugos_naturales.svg', FALSE),
  (7, 'Jugo Surtido', 'Clásico jugo surtido de frutas frescas de estación recién licuado.', 7.00, '/images/jugos_naturales.svg', FALSE),
  (7, 'Jugo Especial', 'Nutritivo jugo especial con frutas selectas, leche, huevo y toque de algarrobina o miel.', 9.00, '/images/jugos_naturales.svg', FALSE),
  (7, 'Jugo de Fresa c/ Leche', 'Cremoso jugo natural de fresas frescas licuadas con leche.', 8.00, '/images/jugos_naturales.svg', FALSE),
  (7, 'Jugo de Naranja Natural', 'Jugo puro de naranja recién exprimido al instante.', 7.00, '/images/jugos_naturales.svg', FALSE),
  (8, 'Alitas BBQ', 'Porción nocturna de alitas crocantes bañadas en salsa barbacoa ahumada, con papas fritas y cremas.', 16.00, '/images/alitas_noche.svg', FALSE),
  (8, 'Alitas a la Maracuyá', 'Crujientes alitas de noche glaseadas en salsa dulce-cítrica de maracuyá, con papas fritas.', 17.00, '/images/alitas_noche.svg', FALSE),
  (8, 'Alitas Picantes', 'Alitas nocturnas bañadas en salsa picante de la casa, acompañadas de papas fritas y cremas.', 16.00, '/images/alitas_noche.svg', FALSE),
  (8, 'Alitas Broster (Noche)', 'Porción nocturna de alitas estilo broaster / broster súper crocantes con papas fritas y cremas.', 15.00, '/images/pavita_dorada.jpg', FALSE),
  (4, 'Pollo Broaster', 'Presa de pollo súper crocante estilo broaster / broster con papas fritas artesanales, ensalada fresca y cremas.', 14.00, '/images/pavita_dorada.jpg', TRUE),
  (4, 'Saltadito de Pollo', 'Trozos de pollo saltadito / saltado al wok con cebolla, tomate, ají amarillo y culantro, servido con papas fritas y arroz.', 16.00, '/images/lomo_saltado.png', TRUE),
  (9, 'Desayuno Lomo al Jugo', 'Jugoso lomo fino saltado al jugo para desayuno, servido con pan crocante o arroz caliente y café/infusión.', 16.00, '/images/lomo_saltado.png', FALSE),
  (9, 'Desayuno Pescado Frito', 'Filete de pescado frito crocante para desayuno, acompañado de pan francés o camote, zarza y café/infusión.', 14.00, '/images/pescado_frito.jpg', FALSE),
  (9, 'Desayuno Americano / Chugurano', 'Huevos al gusto, jamón o salchicha dorada, pan francés crocante y café o infusión caliente.', 12.00, '/images/costilla_dorada.jpg', FALSE),
  (9, 'Sándwich de Pollo Deshilachado', 'Pan crocante relleno con tierno pollo deshilachado, apio, lechuga y mayonesa casera.', 8.00, '/images/sandwich_desayuno.svg', FALSE),
  (9, 'Sándwich de Chicharrón', 'Tradicional pan con chicharrón de cerdo dorado, láminas de camote frito y zarza criolla.', 12.00, '/images/sandwich_desayuno.svg', FALSE),
  (9, 'Sándwich de Lomo al Jugo', 'Pan francés o ciabatta crocante relleno con lomo fino al jugo, cebolla y tomate.', 14.00, '/images/sandwich_desayuno.svg', FALSE),
  (9, 'Sándwich Mixto (Jamón y Queso)', 'Pan tostado caliente con jamón inglés y queso edam fundido.', 6.00, '/images/sandwich_desayuno.svg', FALSE),
  (9, 'Sándwich Triple Clásico', 'Clásico sándwich triple con palta fresca, tomate y huevo duro.', 7.00, '/images/sandwich_desayuno.svg', FALSE),
  (9, 'Café Pasado / c/ Leche', 'Taza de café peruano recién pasado (negro o con leche) e infusiones calientes.', 4.00, '/images/sandwich_desayuno.svg', FALSE)
) AS v(category_id, name, description, price, image_url, includes_entrada)
WHERE NOT EXISTS (
  SELECT 1 FROM menu_items m WHERE LOWER(m.name) = LOWER(v.name)
);

-- Garantizar que Entradas (2) y Bebidas (7) no soliciten entrada al tomar pedidos
UPDATE menu_items
SET includes_entrada = FALSE
WHERE category_id IN (2, 7)
  AND includes_entrada IS DISTINCT FROM FALSE;

-- Usuarios de Sabor Chugurano
-- La contraseña inicial es un marcador: el backend genera una contraseña
-- aleatoria fuerte en el primer arranque y la muestra en los logs de Render.
INSERT INTO users (id, role_id, name, email, password_hash) VALUES
(1, 1, 'Administrador General', 'admin@saborchugurano.pe', '__ROTATE_ON_START__'),
(2, 2, 'Juan Pérez (Mesero)', 'mesero@saborchugurano.pe', '__ROTATE_ON_START__'),
(3, 3, 'Carlos Morales (Cajero)', 'cajero@saborchugurano.pe', '__ROTATE_ON_START__'),
(4, 4, 'Doña Rosa (Cocinera Chef)', 'cocina@saborchugurano.pe', '__ROTATE_ON_START__')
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
