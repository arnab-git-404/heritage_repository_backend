import assert from "node:assert/strict";
import { test } from "node:test";
import { createContactController } from "../controllers/contact.controller.js";
import ServiceError from "../utils/ServiceError.js";

const body = { name: "Asha", email: "asha@example.org", subject: "Takedown", message: "Please remove item 42." };

function run(controller, payload) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, data }); return this; },
    };
    controller({ body: payload }, res);
  });
}

function setup(known) {
  const saved = [];
  const controller = createContactController({
    checkEnquiryType: async (name) => {
      if (!known.includes(name)) throw new ServiceError(400, { errors: [{ msg: "Choose a type of enquiry from the list" }] });
    },
    connect: async () => {},
    model: { create: async (fields) => { saved.push(fields); return { _id: "m1", ...fields }; } },
    notify: async () => {},
    recipient: async () => null,
  });
  return { controller, saved };
}

test("a known enquiry type is saved with the message", async () => {
  const { controller, saved } = setup(["Takedown request"]);
  const { status } = await run(controller, { ...body, enquiryType: "Takedown request" });
  assert.equal(status, 201);
  assert.equal(saved[0].enquiryType, "Takedown request");
});

test("an unknown enquiry type is rejected before anything is saved", async () => {
  const { controller, saved } = setup(["Takedown request"]);
  const { status } = await run(controller, { ...body, enquiryType: "Free iPad" });
  assert.equal(status, 400);
  assert.equal(saved.length, 0);
});

test("the enquiry type stays optional", async () => {
  const { controller, saved } = setup([]);
  assert.equal((await run(controller, body)).status, 201);
  assert.equal(saved[0].enquiryType, "");
});
