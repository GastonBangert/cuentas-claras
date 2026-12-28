# Quién Puso

Dividí los gastos de la juntada sin hacer cuentas: quién pagó, cuánto le toca a cada uno y quién le transfiere a quién.

- Sin cuentas ni instalación: cada juntada se comparte con un link.
- Datos en Firebase Firestore (`juntadas/{id}`); reglas en `firestore.rules`.
- Tres estilos visuales (Clásico, Bodegón y Fiesta): `estilo.js` guarda el elegido en cada dispositivo y `estilos.css` tiene lo que cambia en cada uno.
- Se publica con GitHub Pages desde la rama `main`.

## Configurar
1. Crear un proyecto en Firebase con Firestore.
2. Pegar el `firebaseConfig` en `config.js`.
3. Copiar `firestore.rules` en Firestore > Reglas y publicar.
