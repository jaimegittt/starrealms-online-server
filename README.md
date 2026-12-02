# Star Realms — servidor de salas online

Este servidor es la parte central necesaria para crear salas mediante código y retransmitir los paquetes de juego entre dos jugadores por Internet.

## Estado de esta entrega

Incluye el servidor WebSocket listo para desplegar y el protocolo de comunicación. **Todavía no está conectado al ejecutable del juego**: el cliente actual (`net.c`) usa TCP directo y debe sustituirse por un cliente WebSocket seguro (`wss://`) antes de que Crear/Unirse funcione online. No basta con desplegar este servidor y reutilizar el cliente TCP actual.

## Desplegar gratuitamente en Render

1. Sube esta carpeta a un repositorio GitHub.
2. En Render, crea un servicio nuevo desde ese repositorio (Blueprint si detecta `render.yaml`, o Web Service).
3. Usa Node, `npm install` como build command y `npm start` como start command.
4. Cuando termine, copia el dominio HTTPS asignado, por ejemplo `https://TU-SERVICIO.onrender.com`.
5. El cliente del juego deberá conectarse a `wss://TU-SERVICIO.onrender.com`.

El plan gratuito puede tener suspensión por inactividad, límites o cambios del proveedor. El primer acceso tras una pausa puede tardar. No se garantiza disponibilidad permanente.

## Protocolo WebSocket

Conectar a `wss://<dominio-del-servicio>`.

- Crear sala: enviar texto JSON `{"type":"create"}`. Respuesta `{"type":"created","code":"ABC234"}`.
- Unirse: enviar texto JSON `{"type":"join","code":"ABC234"}`. Respuesta al invitado `{"type":"joined","code":"ABC234"}` y al anfitrión `{"type":"peer_joined","code":"ABC234"}`.
- Durante la partida, enviar tramas binarias de exactamente 8 bytes. El servidor las retransmite sin modificarlas al otro jugador. Así se conserva el formato de acciones/checksum del juego actual.
- Salir: enviar `{"type":"leave"}`.
- Desconexión: el otro jugador recibe `{"type":"peer_left","reason":"..."}`.

Las salas son de dos jugadores, los códigos duran hasta 30 minutos y se eliminan al desconectarse cualquiera de los participantes.

## Prueba de salud

Abrir `https://<dominio-del-servicio>/health`. Debe responder `{"ok":true,"service":"starrealms-room-server"}`.
