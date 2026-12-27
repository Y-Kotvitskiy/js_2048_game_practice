/* eslint-disable no-new-wrappers */
'use strict';

class Block {
  static #nextId = 0;
  #id;
  #value = 0;

  constructor(value) {
    this.#value = value;
    this.#id = Block.#nextId;
    Block.#nextId++;
  }

  get id() {
    return this.#id;
  }

  get value() {
    return this.#value;
  }

  canMarge(block) {
    return this.#value === block.value;
  }

  merge(block) {
    this.#value *= 2;
  }
}

module.exports = Block;
