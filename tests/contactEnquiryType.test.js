import assert from "node:assert/strict";
import { test } from "node:test";
import { createContactController } from "../controllers/contact.controller.js";
import ServiceError from "../utils/ServiceError.js";

const body = { name: "Asha", email: "asha@example.org", subject: "Takedown", message: "Please remove item 42." };
const TAKEDOWN = "64b000000000000000000001";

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

function setup(types) {
  const saved = [];
  const controller = createContactController({
    resolveEnquiryType: async (id) => {
      if (!types[id]) throw new ServiceError(400, { errors: [{ msg: "Choose a type of enquiry from the list" }] });
      return types[id];
    },
    connect: async () => {},
    model: { create: async (fields) => { saved.push(fields); return { _id: "m1", ...fields }; } },
    notify: async () => {},
    recipient: async () => null,
  });
  return { controller, saved };
}

test("a known enquiry type is saved by id with its name looked up", async () => {
  const { controller, saved } = setup({ [TAKEDOWN]: "Takedown request" });
  const { status } = await run(controller, { ...body, enquiryTypeId: TAKEDOWN, enquiryType: "Spoofed name" });
  assert.equal(status, 201);
  assert.equal(saved[0].enquiryTypeId, TAKEDOWN);
  assert.equal(saved[0].enquiryType, "Takedown request", "the visitor cannot choose the stored name");
});

test("an unknown or malformed enquiry type is rejected before anything is saved", async () => {
  const { controller, saved } = setup({ [TAKEDOWN]: "Takedown request" });
  assert.equal((await run(controller, { ...body, enquiryTypeId: "64b000000000000000000002" })).status, 400);
  assert.equal((await run(controller, { ...body, enquiryTypeId: "free-ipad" })).status, 400);
  assert.equal(saved.length, 0);
});

test("the enquiry type stays optional", async () => {
  const { controller, saved } = setup({});
  assert.equal((await run(controller, body)).status, 201);
  assert.equal(saved[0].enquiryTypeId, null);
  assert.equal(saved[0].enquiryType, "");
});
