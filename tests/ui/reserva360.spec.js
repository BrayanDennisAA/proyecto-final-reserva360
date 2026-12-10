"use strict";
const { test, expect } = require("./fixtures");
const { http } = require("../helpers/stack");

/**
 * PRUEBAS UI / E2E – Reserva360 (Playwright). Requisito 5.4 (≥5 escenarios).
 * Datos controlados: la pila se crea limpia en cada prueba (ver fixtures.js).
 */
test.describe("Reserva360 UI", () => {
  test("UI-01 la pantalla carga y presenta las habitaciones con su disponibilidad", async ({ page, reserva }) => {
    await reserva.goto();

    await expect(page.getByRole("heading", { level: 1, name: "Habitaciones disponibles" })).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(3);

    const suite = reserva.roomCard("Suite Andina");
    await expect(suite).toContainText("R101");
    await expect(suite).toContainText("$120");
    await expect(suite.getByText("Disponible", { exact: true })).toBeVisible();
    await expect(reserva.roomCard("Habitación Ejecutiva").getByText("Disponible", { exact: true })).toBeVisible();
    await expect(reserva.roomCard("Habitación Familiar").getByText("No disponible")).toBeVisible();
    await expect(page.getByText("Todavía no hay reservas.")).toBeVisible();
  });

  test("UI-02 la habitación no disponible (R103) no puede seleccionarse para una reserva", async ({ reserva }) => {
    await reserva.goto();

    // El selector sólo ofrece las habitaciones disponibles
    await expect(reserva.room.locator("option")).toHaveText([
      "Selecciona una habitación",
      "R101 – Suite Andina",
      "R102 – Habitación Ejecutiva",
    ]);
    await expect(reserva.room.locator("option", { hasText: "R103" })).toHaveCount(0);
    // Intentar forzar la selección falla: la opción no existe
    await expect(reserva.room.selectOption("R103", { timeout: 1000 })).rejects.toThrow();
  });

  test("UI-03 un usuario completa una reserva válida y recibe confirmación", async ({ reserva }) => {
    await reserva.goto();

    await reserva.book({ name: "Ana Pérez", roomId: "R101", nights: 3 });

    await expect(reserva.message).toHaveText("Reserva B0001 confirmada correctamente.");
    // El formulario se reinicia con los valores por defecto
    await expect(reserva.guestName).toHaveValue("");
    await expect(reserva.nights).toHaveValue("2");
  });

  test.describe("UI-04 solicitudes inválidas o incompletas muestran validación comprensible", () => {
    test("UI-04a campos vacíos: el navegador bloquea el envío y no se llama a la API", async ({ page, reserva }) => {
      await reserva.goto();
      const posts = [];
      page.on("request", (r) => { if (r.method() === "POST") posts.push(r.url()); });

      await reserva.submit.click();

      await expect(reserva.guestName).toHaveJSProperty("validity.valueMissing", true);
      expect(await reserva.guestName.evaluate((el) => el.validationMessage)).not.toBe("");
      await expect(reserva.message).toHaveText(""); // no hubo intento de reserva
      expect(posts).toHaveLength(0);
    });

    test("UI-04b noches fuera de rango (0 y 31): el navegador bloquea el envío", async ({ page, reserva }) => {
      await reserva.goto();
      const posts = [];
      page.on("request", (r) => { if (r.method() === "POST") posts.push(r.url()); });
      await reserva.fillBooking({ name: "Ana Pérez", roomId: "R101" });

      await reserva.nights.fill("0");
      await reserva.submit.click();
      await expect(reserva.nights).toHaveJSProperty("validity.rangeUnderflow", true);

      await reserva.nights.fill("31");
      await reserva.submit.click();
      await expect(reserva.nights).toHaveJSProperty("validity.rangeOverflow", true);
      expect(posts).toHaveLength(0);
    });

    test("UI-04c habitación sin seleccionar: el navegador exige elegir una habitación", async ({ reserva }) => {
      await reserva.goto();
      await reserva.fillBooking({ name: "Ana Pérez", nights: 2 });
      await reserva.submit.click();
      await expect(reserva.room).toHaveJSProperty("validity.valueMissing", true);
    });

    test("UI-04d nombre sólo con espacios: pasa la validación del navegador y la API responde con mensaje comprensible", async ({ reserva }) => {
      await reserva.goto();
      await reserva.book({ name: "   ", roomId: "R101", nights: 2 });

      await expect(reserva.message).toHaveText("customerName, roomId y nights (1-30) son obligatorios");
      await expect(reserva.bookingList).toHaveText("Todavía no hay reservas.");
    });
  });

  test("UI-05 tras confirmar, la habitación deja de estar disponible y la reserva aparece en el listado", async ({ reserva }) => {
    await reserva.goto();

    await reserva.book({ name: "Ana Pérez", roomId: "R101", nights: 2 });
    await expect(reserva.message).toContainText("confirmada correctamente");

    // Habitación ya no disponible: tarjeta y selector
    await expect(reserva.roomCard("Suite Andina").getByText("No disponible")).toBeVisible();
    await expect(reserva.room.locator("option", { hasText: "R101" })).toHaveCount(0);
    await expect(reserva.room.locator("option", { hasText: "R102" })).toHaveCount(1);
    // Reserva visible en el listado
    await expect(reserva.bookingList).toContainText("B0001 · Ana Pérez · R101 · 2 noches · CONFIRMED");
    await expect(reserva.bookingList.locator(".booking-row")).toHaveCount(1);
  });

  test("UI-06 conflicto: otro cliente reserva la misma habitación antes de confirmar → mensaje de error y sin reserva nueva", async ({ reserva, stack }) => {
    await reserva.goto(); // la UI aún muestra R101 como disponible
    const other = await http("POST", `${stack.booking.url}/bookings`, { customerName: "Otro Cliente", roomId: "R101", nights: 1 });
    expect(other.status).toBe(201);

    await reserva.book({ name: "Ana Pérez", roomId: "R101", nights: 2 });

    await expect(reserva.message).toHaveText("La habitación no está disponible");
    await expect(reserva.message).not.toContainText("confirmada");
    // Sólo existe la reserva del otro cliente (tras refrescar la vista)
    await reserva.page.reload();
    await expect(reserva.bookingList.locator(".booking-row")).toHaveCount(1);
    await expect(reserva.bookingList).toContainText("Otro Cliente");
  });

  test("UI-07 Inventory caído: la UI informa 'Servicio no disponible' sin romperse", async ({ page, reserva, stack }) => {
    await stack.inventory.stop();

    await page.goto("/");

    await expect(page.getByText("Servicio no disponible")).toBeVisible();
    await expect(reserva.message).toHaveText("Servicio temporalmente no disponible");
    await expect(page.getByRole("article")).toHaveCount(0);
  });

  // DEFECTO CONOCIDO D-03 (XSS almacenado): app.js inserta customerName con innerHTML sin escapar.
  // test.fail(): se espera que FALLE hoy; si se corrige el defecto, Playwright lo marcará como "unexpected pass".
  test("UI-D01 [DEFECTO D-03] el nombre del huésped se muestra como texto y no ejecuta HTML/JS", async ({ page, reserva }) => {
    test.fail(true, "D-03: XSS almacenado en el listado de reservas (public/app.js usa innerHTML)");
    await reserva.goto();

    await reserva.book({ name: '<img src=x onerror="window.__xss=1">', roomId: "R101", nights: 1 });
    await expect(reserva.message).toContainText("confirmada correctamente");

    // Aserción determinista (lo que ve el usuario): el nombre aparece como TEXTO literal y no se inyecta ningún <img>.
    await expect(reserva.bookingList.locator(".booking-row")).toHaveCount(1);
    await expect(reserva.bookingList.locator("img")).toHaveCount(0); // hoy: 1 <img> inyectado → el test falla (esperado)
    await expect(reserva.bookingList).toContainText('<img src=x onerror="window.__xss=1">');
  });
});
