-- schema.sql - Sabor Chugurano

CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50) UNIQUE NOT NULL
);

INSERT OR IGNORE INTO roles (id, name) VALUES (1, 'Administrador'), (2, 'Mesero'), (3, 'Cajero'), (4, 'Cocinero / Chef'), (5, 'Cliente');
UPDATE roles SET name = 'Cocinero / Chef' WHERE id = 4;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_id INTEGER REFERENCES roles(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    price NUMERIC(10, 2) NOT NULL,
    image_url VARCHAR(255),
    is_available BOOLEAN DEFAULT 1,
    includes_entrada BOOLEAN DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    table_number INTEGER,
    customer_name VARCHAR(100),
    status VARCHAR(50) DEFAULT 'Pendiente',
    total_amount NUMERIC(10, 2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS kitchen_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('delay', 'removed')),
    item_name VARCHAR(150),
    minutes INTEGER,
    message VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_kitchen_alerts_waiter_id ON kitchen_alerts(waiter_id, id DESC);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    cashier_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    payment_method VARCHAR(50) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'Completado',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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

-- Menú Diario Configurable (pizarra del día)
-- entradas y platos se guardan como JSON para conservar el formato que consume el frontend
CREATE TABLE IF NOT EXISTS daily_menus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha VARCHAR(10) NOT NULL UNIQUE,
    activo BOOLEAN DEFAULT 1,
    precio_menu NUMERIC(10, 2) DEFAULT 10.00,
    entradas TEXT DEFAULT '[]',
    platos TEXT DEFAULT '[]',
    notas TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Clientes para facturación
CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venta_id INTEGER REFERENCES ventas(id) ON DELETE CASCADE,
    producto_id INTEGER,
    nombre VARCHAR(150) NOT NULL,
    cantidad INTEGER NOT NULL,
    precio_unitario NUMERIC(10, 2) NOT NULL,
    subtotal NUMERIC(10, 2) NOT NULL
);

-- Clientes por defecto
INSERT OR IGNORE INTO clientes (id, nombre, dni, direccion, telefono) VALUES
(1, 'Clientes Varios / Mostrador', '00000000', 'Chugur / Lima', ''),
(2, 'Juan Carlos Mendoza', '47589632', 'Av. Las Palmeras 340', '987654321');

INSERT OR IGNORE INTO clientes (id, nombre, ruc, direccion, telefono) VALUES
(3, 'Inversiones Chugur SAC', '20601234567', 'Jr. Comercio 512, Lima', '945123789');

-- Categorías de Sabor Chugurano
INSERT OR IGNORE INTO categories (id, name) VALUES 
(1, 'Menú del Día (Inc. Entrada)'),
(2, 'Entradas'),
(3, 'Pescados y Mariscos'),
(4, 'Pollos y Carnes'),
(5, 'Chaufas'),
(6, 'Parrillas'),
(7, 'Bebidas'),
(8, 'Menú de Noche (Alitas)'),
(9, 'Desayunos y Sándwiches');

-- Platos de Sabor Chugurano
INSERT OR IGNORE INTO menu_items (id, category_id, name, description, price, image_url, is_available) VALUES 
(1, 1, 'Costilla Dorada (Menú)', 'Jugosa costilla de cerdo dorada al punto, con arroz graneado y ensalada fresca. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/costilla_dorada.jpg', 1),
(2, 1, 'Pavita (Menú)', 'Tierna pavita dorada con aderezo casero chugurano, arroz y ensalada. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/pavita_dorada.jpg', 1),
(3, 1, 'Seco a la Norteña de Pollo (Menú)', 'Guiso norteño tradicional de pollo al culantro y chicha de jora, con frejoles y arroz. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/seco_pollo.jpg', 1),
(4, 1, 'Pescado Frito (Menú)', 'Filete de pescado crocante servido con arroz, yucas doradas y zarza criolla. ¡Incluye Entrada a elección: Sopa del Día o Papa a la Huancaína!', 10.00, '/images/pescado_frito.jpg', 1),
(5, 2, 'Sopa del Día', 'Reconfortante caldo casero con fideos, verduras selectas y hierbas andinas aromáticas. (Incluida con el Menú del Día o a la carta).', 6.00, '/images/sopa_del_dia.jpg', 1),
(6, 2, 'Papa a la Huancaína', 'Rodajas de papa sancochada bañadas en cremosa salsa huancaína tradicional, huevo duro y aceituna. (Incluida con el Menú del Día o a la carta).', 8.00, '/images/papa_huancaina.jpg', 1),
(7, 3, 'Filete d'' Tilapia', 'Filete de tilapia fresca a la plancha con arroz blanco, guarnición de papas o yucas y ensalada fresca.', 13.00, '/images/pescado_frito.jpg', 1),
(8, 3, 'Chicharrón d'' Pota', 'Trozos crocantes de pota marina en tempura criolla, acompañados de yucas fritas, salsa tártara y zarza de cebolla roja.', 14.00, '/images/chicharron_pota.jpg', 1),
(9, 3, 'Trucha Frita', 'Trucha entera dorada al punto crocante con papas doradas, arroz blanco y zarza criolla con limón norteño.', 20.00, '/images/trucha_frita.jpg', 1),
(10, 3, 'Chicharrón d'' Pescado', 'Dados de pescado fresco rebozados y fritos al punto crujiente, servidos con yucas y salsa tártara.', 25.00, '/images/chicharron_pescado.jpg', 1),
(11, 3, 'Arroz c/ Mariscos', 'Arroz criollo flameado al wok con mixtura de mariscos frescos, ají panca, pisco y culantro, con toque de queso.', 25.00, '/images/arroz_mariscos.png', 1),
(12, 3, 'Ceviche Simple', 'Pescado fresco del día marinado al instante en puro limón norteño, ají limo, cebolla roja, camote glaseado y choclo.', 25.00, '/images/ceviche_hero.png', 1),
(13, 3, 'Ceviche Mixto', 'Pescado fresco y mixtura marina selecta marinados con ají limo, camote glaseado, choclo y canchita.', 30.00, '/images/ceviche_mixto.jpg', 1),
(14, 3, 'Dúo Marino', 'Ceviche fresco tradicional acompañado de crujiente chicharrón de pescado o pota.', 29.00, '/images/chicharron_pescado.jpg', 1),
(15, 3, 'Trío Marino', 'Festín marino completo: Ceviche clásico + Arroz con mariscos flameado + Chicharrón de pescado crocante.', 35.00, '/images/trio_marino.jpg', 1),
(16, 3, 'Frito c/ Ceviche', 'Filete de pescado crocante servido con porción de ceviche fresco norteño y camote.', 15.00, '/images/pescado_frito.jpg', 1),
(17, 3, 'Leche d'' Tigre', 'Copa de concentrado marino cítrico y picante con trozos de pescado, canchita serrana y chicharrón.', 15.00, '/images/ceviche_mixto.jpg', 1),
(18, 4, 'Pollo Frito', 'Presa crujiente de pollo dorado con finas especias secretas, papas fritas y ensalada fresca.', 13.00, '/images/pavita_dorada.jpg', 1),
(19, 4, 'Alita Broster', 'Porción de alitas crocantes estilo broaster con papas fritas artesanales y cremas caseras.', 13.00, '/images/pavita_dorada.jpg', 1),
(20, 4, 'Pechuga a la Plancha', 'Filete de pechuga de pollo marinada y sellada a la plancha con papas fritas y ensalada fresca.', 13.00, '/images/pavita_dorada.jpg', 1),
(21, 4, 'Milanesa d'' Pollo', 'Pechuga apanada dorada y crujiente servida con papas fritas y arroz blanco bien graneado.', 18.00, '/images/pavita_dorada.jpg', 1),
(22, 4, 'Chuleta d'' Chancho', 'Jugosa chuleta de cerdo a la plancha/parrilla con papas doradas, arroz y ensalada mixta.', 20.00, '/images/costilla_dorada.jpg', 1),
(23, 4, 'Lomo Saltado', 'Trozos de lomo fino salteados al wok con cebolla, tomate, ají amarillo y culantro, con papas fritas y arroz.', 25.00, '/images/lomo_saltado.png', 1),
(24, 4, 'Chicharrón Pollo', 'Trocitos jugosos de pollo marinados al limón y especias, fritos crocantes con papas fritas y salsas.', 18.00, '/images/pavita_dorada.jpg', 1),
(25, 5, 'Chaufa Pollo', 'Arroz al wok flameado con dados de pechuga de pollo, cebollita china fresca, huevo revuelto y aceite de ajonjolí.', 14.00, '/images/arroz_mariscos.png', 1),
(26, 5, 'Chaufa Carne', 'Arroz salteado con lomo de res tierno, cebollita china y salsa de soya al estilo chifa tradicional.', 18.00, '/images/lomo_saltado.png', 1),
(27, 5, 'Chaufa Mixto', 'Arroz flameado al wok con trozos de pollo, carne de res, huevo revuelto y toques aromáticos de kion y sésamo.', 20.00, '/images/arroz_mariscos.png', 1),
(28, 6, 'Parrilla Simple', 'Corte tierno a las brasas sazonado con chimichurri de la casa, papas fritas y ensalada parrillera.', 20.00, '/images/lomo_saltado.png', 1),
(29, 6, 'Parrilla Mixta', 'Generosa combinación a la brasa con carne de res, chuleta, chorizo y pollo, con papas y cremas.', 25.00, '/images/costilla_dorada.jpg', 1),
(30, 6, 'Parrilla a lo Pobre', 'Carne a la parrilla montada con plátano frito dulce, dos huevos fritos a caballo, papas fritas y arroz.', 28.00, '/images/costilla_dorada.jpg', 1),
(31, 7, 'Chicha Morada Tradicional (Jarra)', 'Bebida ancestral peruana a base de maíz morado, piña, manzana, canela, clavo de olor y limón fresco.', 8.00, '/images/chicha_morada.png', 1),
(32, 7, 'Gaseosa / Refresco Personal', 'Bebida helada personal (Inca Kola / Coca Cola de 500ml).', 5.00, '/images/gaseosa_refresco.jpg', 1),
(33, 7, 'Inca Kola 1 Litro', 'Botella de Inca Kola helada de 1 Litro, ideal para compartir en mesa.', 8.00, '/images/gaseosa_refresco.jpg', 1),
(34, 7, 'Inca Kola 1.5 Litros', 'Botella de Inca Kola helada de 1.5 Litros (litro y medio).', 10.00, '/images/gaseosa_refresco.jpg', 1),
(35, 7, 'Inca Kola 2 Litros', 'Botella familiar de Inca Kola helada de 2 Litros.', 13.00, '/images/gaseosa_refresco.jpg', 1),
(36, 7, 'Inca Kola 3 Litros', 'Botella súper familiar de Inca Kola helada de 3 Litros.', 16.00, '/images/gaseosa_refresco.jpg', 1),
(37, 7, 'Coca-Cola 1 Litro', 'Botella de Coca-Cola helada de 1 Litro, ideal para compartir en mesa.', 8.00, '/images/gaseosa_refresco.jpg', 1),
(38, 7, 'Coca-Cola 1.5 Litros', 'Botella de Coca-Cola helada de 1.5 Litros (litro y medio).', 10.00, '/images/gaseosa_refresco.jpg', 1),
(39, 7, 'Coca-Cola 2 Litros', 'Botella familiar de Coca-Cola helada de 2 Litros.', 13.00, '/images/gaseosa_refresco.jpg', 1),
(40, 7, 'Coca-Cola 3 Litros', 'Botella súper familiar de Coca-Cola helada de 3 Litros.', 16.00, '/images/gaseosa_refresco.jpg', 1),
(41, 7, 'Agua San Luis Sin Gas (625 ml)', 'Agua mineral San Luis sin gas helada o al tiempo (botella personal).', 3.00, '/images/agua_sin_gas.svg', 1),
(42, 7, 'Agua San Luis Con Gas (625 ml)', 'Agua mineral San Luis con gas bien helada (botella personal).', 3.50, '/images/agua_con_gas.svg', 1),
(43, 7, 'Agua San Luis 2.5 Litros', 'Botella familiar de agua San Luis sin gas de 2.5 Litros.', 7.00, '/images/agua_sin_gas.svg', 1),
(44, 7, 'Agua Cielo Sin Gas (625 ml)', 'Agua Cielo sin gas helada o al tiempo (botella personal).', 3.00, '/images/agua_sin_gas.svg', 1),
(45, 7, 'Agua Cielo Con Gas (625 ml)', 'Agua Cielo con gas bien helada (botella personal).', 3.50, '/images/agua_con_gas.svg', 1),
(46, 7, 'Agua Cielo 1 Litro', 'Botella de agua Cielo sin gas de 1 Litro.', 4.50, '/images/agua_sin_gas.svg', 1),
(47, 7, 'Agua San Mateo Sin Gas (600 ml)', 'Agua mineral de manantial San Mateo sin gas (botella personal).', 3.50, '/images/agua_sin_gas.svg', 1),
(48, 7, 'Agua San Mateo Con Gas (600 ml)', 'Agua mineral de manantial San Mateo con gas (botella personal).', 4.00, '/images/agua_con_gas.svg', 1),
(49, 7, 'Agua Mineral Socosani (500 ml)', 'Agua mineral natural gasificada Socosani bien helada.', 4.00, '/images/agua_con_gas.svg', 1),
(50, 7, 'Inca Kola Gordita (625 ml)', 'Clásica botella de vidrio Inca Kola Gordita bien helada de 625 ml.', 6.00, '/images/gaseosa_refresco.jpg', 1);

INSERT OR IGNORE INTO menu_items (id, category_id, name, description, price, image_url, is_available, includes_entrada) VALUES
(51, 7, 'Jugo de Papaya', 'Jugo natural recién licuado de papaya fresca (ideal para desayuno o acompañar tus comidas).', 6.00, '/images/jugos_naturales.svg', 1, 0),
(52, 7, 'Jugo de Piña', 'Refrescante jugo natural de piña golden recién preparado.', 6.00, '/images/jugos_naturales.svg', 1, 0),
(53, 7, 'Jugo Surtido', 'Clásico jugo surtido de frutas frescas de estación recién licuado.', 7.00, '/images/jugos_naturales.svg', 1, 0),
(54, 7, 'Jugo Especial', 'Nutritivo jugo especial con frutas selectas, leche, huevo y toque de algarrobina o miel.', 9.00, '/images/jugos_naturales.svg', 1, 0),
(55, 7, 'Jugo de Fresa c/ Leche', 'Cremoso jugo natural de fresas frescas licuadas con leche.', 8.00, '/images/jugos_naturales.svg', 1, 0),
(56, 7, 'Jugo de Naranja Natural', 'Jugo puro de naranja recién exprimido al instante.', 7.00, '/images/jugos_naturales.svg', 1, 0),
(57, 8, 'Alitas BBQ', 'Porción nocturna de alitas crocantes bañadas en salsa barbacoa ahumada, con papas fritas y cremas.', 16.00, '/images/alitas_noche.svg', 1, 0),
(58, 8, 'Alitas a la Maracuyá', 'Crujientes alitas de noche glaseadas en salsa dulce-cítrica de maracuyá, con papas fritas.', 17.00, '/images/alitas_noche.svg', 1, 0),
(59, 8, 'Alitas Picantes', 'Alitas nocturnas bañadas en salsa picante de la casa, acompañadas de papas fritas y cremas.', 16.00, '/images/alitas_noche.svg', 1, 0),
(60, 8, 'Alitas Broster (Noche)', 'Porción nocturna de alitas estilo broaster / broster súper crocantes con papas fritas y cremas.', 15.00, '/images/pavita_dorada.jpg', 1, 0),
(61, 9, 'Desayuno Lomo al Jugo', 'Jugoso lomo fino saltado al jugo para desayuno, servido con pan crocante o arroz caliente y café/infusión.', 16.00, '/images/lomo_saltado.png', 1, 0),
(62, 9, 'Desayuno Pescado Frito', 'Filete de pescado frito crocante para desayuno, acompañado de pan francés o camote, zarza y café/infusión.', 14.00, '/images/pescado_frito.jpg', 1, 0),
(63, 9, 'Desayuno Americano / Chugurano', 'Huevos al gusto, jamón o salchicha dorada, pan francés crocante y café o infusión caliente.', 12.00, '/images/costilla_dorada.jpg', 1, 0),
(64, 9, 'Sándwich de Pollo Deshilachado', 'Pan crocante relleno con tierno pollo deshilachado, apio, lechuga y mayonesa casera.', 8.00, '/images/sandwich_desayuno.svg', 1, 0),
(65, 9, 'Sándwich de Chicharrón', 'Tradicional pan con chicharrón de cerdo dorado, láminas de camote frito y zarza criolla.', 12.00, '/images/sandwich_desayuno.svg', 1, 0),
(66, 9, 'Sándwich de Lomo al Jugo', 'Pan francés o ciabatta crocante relleno con lomo fino al jugo, cebolla y tomate.', 14.00, '/images/sandwich_desayuno.svg', 1, 0),
(67, 9, 'Sándwich Mixto (Jamón y Queso)', 'Pan tostado caliente con jamón inglés y queso edam fundido.', 6.00, '/images/sandwich_desayuno.svg', 1, 0),
(68, 9, 'Sándwich Triple Clásico', 'Clásico sándwich triple con palta fresca, tomate y huevo duro.', 7.00, '/images/sandwich_desayuno.svg', 1, 0),
(69, 9, 'Café Pasado / c/ Leche', 'Taza de café peruano recién pasado (negro o con leche) e infusiones calientes.', 4.00, '/images/sandwich_desayuno.svg', 1, 0),
(70, 4, 'Pollo Broaster', 'Presa de pollo súper crocante estilo broaster / broster con papas fritas artesanales, ensalada fresca y cremas.', 14.00, '/images/pavita_dorada.jpg', 1, 1),
(71, 4, 'Saltadito de Pollo', 'Trozos de pollo saltadito / saltado al wok con cebolla, tomate, ají amarillo y culantro, servido con papas fritas y arroz.', 16.00, '/images/lomo_saltado.png', 1, 1);

-- Usuarios de Sabor Chugurano
-- El backend reemplaza este marcador por una contraseña aleatoria fuerte al iniciar.
INSERT OR IGNORE INTO users (id, role_id, name, email, password_hash) VALUES 
(1, 1, 'Administrador General', 'admin@saborchugurano.pe', '__ROTATE_ON_START__'),
(2, 2, 'Juan Pérez (Mesero)', 'mesero@saborchugurano.pe', '__ROTATE_ON_START__'),
(3, 3, 'Carlos Morales (Cajero)', 'cajero@saborchugurano.pe', '__ROTATE_ON_START__'),
(4, 4, 'Doña Rosa (Cocinera Chef)', 'cocina@saborchugurano.pe', '__ROTATE_ON_START__');
