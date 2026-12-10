"use strict";
const { expect } = require("@playwright/test");

/**
 * Page Object de la única pantalla de Reserva360. Se justifica porque habitaciones, formulario y
 * listado se usan en casi todos los escenarios. Locators por rol/label/texto (sin XPath).
 * El listado de reservas (#booking-list) no tiene rol ni test-id en la app base → único selector por id.
 */
class ReservaPage {
  constructor(page) {
    this.page = page;
    this.systemStatus = page.getByText(/Servicios operativos|Servicio no disponible|Comprobando servicios/);
    this.guestName = page.getByLabel("Nombre del huésped");
    // El <label> envuelve al <select>; su nombre accesible incluye las opciones, por eso se usa el rol (único combobox).
    this.room = page.getByRole("combobox");
    this.nights = page.getByLabel("Noches");
    this.submit = page.getByRole("button", { name: "Confirmar reserva" });
    this.message = page.getByRole("status");
    this.bookingList = page.locator("#booking-list");
  }

  async goto() {
    await this.page.goto("/");
    await expect(this.systemStatus).toHaveText("Servicios operativos");
  }

  /** Tarjeta de una habitación identificada por su nombre visible. */
  roomCard(name) {
    return this.page.getByRole("article").filter({ has: this.page.getByRole("heading", { name }) });
  }

  async fillBooking({ name, roomId, nights }) {
    if (name !== undefined) await this.guestName.fill(name);
    if (roomId !== undefined) await this.room.selectOption(roomId);
    if (nights !== undefined) await this.nights.fill(String(nights));
  }

  async book(data) {
    await this.fillBooking(data);
    await this.submit.click();
  }
}

module.exports = { ReservaPage };
