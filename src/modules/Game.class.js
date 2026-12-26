/* eslint-disable no-new-wrappers */
'use strict';

/**
 * This class represents the game.
 * Now it has a basic structure, that is needed for testing.
 * Feel free to add more props and methods if needed.
 */

// const LOSE_STATE = [
//   [0, 16, 0, 0],
//   [16, 64, 16, 256],
//   [4, 0, 8, 2],
//   [2, 8, 2, 4],
// ];

class Game {
  // #region Constants & Static Helpers
  static STATUSES = {
    idle: 'idle',
    playing: 'playing',
    win: 'win',
    lose: 'lose',
  };

  static DIRECTIONS = {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
  };

  static coordKey(row, col) {
    return `${row}-${col}`;
  }
  // #endregion

  // #region State & Config
  size = 4;
  startBlockCount = 2;
  winValue = 2048;

  status = Game.STATUSES.idle;
  score = 0;
  board = [];
  hasMoved = false;
  renderedBlocks = new Map();

  newBlocksKeys = [];
  mergedBlocksKeys = [];

  gameUI = {
    gameWrapper: null,
    gameField: null,
    startButton: null,
    gameScore: null,
    messageLose: null,
    messageWin: null,
    messageStart: null,
  };
  /**
   * Creates a new game instance.
   *
   * @param {number[][]} initialState
   * The initial state of the board.
   * @default
   * [[0, 0, 0, 0],
   *  [0, 0, 0, 0],
   *  [0, 0, 0, 0],
   *  [0, 0, 0, 0]]
   *
   * If passed, the board will be initialized with the provided
   * initial state.
   */
  constructor(initialState = null, gameUI = {}) {
    if (initialState) {
      this.board = this.getBoardFromNumbers(initialState);
    } else {
      this.board = this.createEmptyBoard();
    }

    this.gameUI = { ...this.gameUI, ...gameUI };
    this.gameUI.gameWrapper = gameUI.gameField?.closest('.game-wrapper');
    this.initUIEvents();
  }

  // #endregion

  // #region Public API (Tests & Controls)
  moveLeft() {
    this.move(Game.DIRECTIONS.left);
  }

  moveRight() {
    this.move(Game.DIRECTIONS.right);
  }

  moveUp() {
    this.move(Game.DIRECTIONS.up);
  }

  moveDown() {
    this.move(Game.DIRECTIONS.down);
  }

  /**
   * @returns {number}
   */
  getScore() {
    return this.score;
  }

  /**
   * @returns {number[][]}
   */
  getState() {
    return this.boardToNumber(this.board);
  }

  /**
   * Returns the current game status.
   *
   * @returns {string} One of: 'idle', 'playing', 'win', 'lose'
   *
   * `idle` - the game has not started yet (the initial state);
   * `playing` - the game is in progress;
   * `win` - the game is won;
   * `lose` - the game is lost
   */
  getStatus() {
    return this.status;
  }

  /**
   * Starts the game.
   */
  start() {
    this.status = Game.STATUSES.playing;
    this.hideMessages();
    this.addInitialBlocks();
    this.render();
  }

  /**
   * Resets the game.
   */
  restart() {
    this.score = 0;
    this.status = Game.STATUSES.playing;
    this.newBlocksKeys = [];
    this.mergedBlocksKeys = [];
    this.board = this.createEmptyBoard();
    this.hideMessages();
    this.deleteCells();
    this.addInitialBlocks();
    this.render();
  }

  // #endregion

  // #region Game Mechanics

  // #region Move pipeline
  move(direction) {
    const { playing, win, lose } = Game.STATUSES;

    if (this.status !== playing && this.status !== win) {
      return;
    }

    this.onFirstMove();

    const prevState = JSON.stringify(this.getState());

    this.mergedBlocksKeys = [];

    this.slideBoard(direction);

    if (JSON.stringify(this.getState()) === prevState) {
      return;
    }

    this.newBlocksKeys = [];
    this.addBlock();

    if (!this.hasNextMove() && this.status === playing) {
      this.setGameStatus(lose);
    }

    this.render();
  }

  onFirstMove() {
    if (this.hasMoved) {
      return;
    }

    this.hasMoved = true;
    this.showRestartButton();
  }

  slideBoard(direction) {
    const { board: state, mergedBlocksKeys, slideBlocksLeft } = this;

    for (let rowIndex = 0; rowIndex < this.size; rowIndex++) {
      const coords = Array.from({ length: this.size }, (_, colIndex) =>
        this.getCoordAt(direction, rowIndex, colIndex),
      );
      const { newRow, rowMergedBlocks, scoreGain, maxNewBlockValue } =
        slideBlocksLeft(coords.map(([row, col]) => this.board[row][col]));

      if (maxNewBlockValue === this.winValue) {
        this.setGameStatus(Game.STATUSES.win);
      }

      this.score += scoreGain;

      newRow.forEach((value, colIndex) => {
        const [row, col] = coords[colIndex];

        state[row][col] = value;
      });

      rowMergedBlocks.forEach((colIndex) => {
        const [row, col] = coords[colIndex];

        mergedBlocksKeys.push(Game.coordKey(row, col));
      });
    }
  }

  slideBlocksLeft(row) {
    const size = row.length;
    const rowMergedBlocks = [];
    let scoreGain = 0;
    let maxMergedValue = 0;
    let newRow = row.filter(Boolean);

    for (let i = 0; i < newRow.length; i++) {
      const currentBlock = newRow[i];
      const nextBlock = newRow[i + 1];

      if (currentBlock && nextBlock && currentBlock.canMarge(nextBlock)) {
        nextBlock.merge(currentBlock);
        scoreGain += nextBlock.value;
        maxMergedValue = Math.max(maxMergedValue, nextBlock.value);
        newRow.splice(i, 1);
        rowMergedBlocks.push(i);
      }
    }

    newRow = newRow.concat(Array(Math.max(0, size - newRow.length)).fill(0));

    return {
      newRow,
      rowMergedBlocks,
      scoreGain,
      maxNewBlockValue: maxMergedValue,
    };
  }

  getCoordAt(direction, rowIndex, colIndex) {
    const { left, right, up, down } = Game.DIRECTIONS;

    switch (direction) {
      case left:
        return [rowIndex, colIndex];

      case right:
        return [rowIndex, this.size - 1 - colIndex];

      case up:
        return [colIndex, rowIndex];

      case down:
        return [this.size - 1 - colIndex, rowIndex];
    }
  }

  // #endregion Move pipeline

  // #region Spawning & Rules
  addBlock() {
    const { board, newBlocksKeys: newBlocks } = this;
    const zeroBlocks = [];

    const getNewBlockValue = () => (Math.random() < 0.9 ? 2 : 4);

    board.forEach((row, rowIndex) =>
      row.forEach((value, colIndex) => {
        if (!value) {
          zeroBlocks.push([rowIndex, colIndex]);
        }
      }),
    );

    if (zeroBlocks.length === 0) {
      return;
    }

    const newBlockIndex = Math.floor(Math.random() * zeroBlocks.length);
    const [zeroRow, zeroCol] = zeroBlocks[newBlockIndex];

    board[zeroRow][zeroCol] = new Block(getNewBlockValue());
    newBlocks.push(Game.coordKey(zeroRow, zeroCol));
  }

  addInitialBlocks() {
    for (let i = 0; i < this.startBlockCount; i++) {
      this.addBlock();
    }
  }

  hasNextMove() {
    const { board: state, size } = this;

    for (let rowIndex = 0; rowIndex < size; rowIndex++) {
      for (let colIndex = 0; colIndex < size; colIndex++) {
        const value = state[rowIndex][colIndex]?.value;

        if (
          !value ||
          value === state[rowIndex + 1]?.[colIndex]?.value ||
          value === state[rowIndex][colIndex + 1]?.value
        ) {
          return true;
        }
      }
    }

    return false;
  }

  // #endregion Spawning & Rules

  // #region Board Helpers
  createEmptyBoard() {
    const { size } = this;

    return Array.from({ length: size }, () => Array(size).fill(null));
  }

  getBoardFromNumbers(numberBoard) {
    return this.board.map((row) =>
      row.map((cell) => (cell ? new Block(cell) : null)),
    );
  }

  boardToNumber(board) {
    return board.map((row) => row.map((cell) => (cell ? cell.value : 0)));
  }
  // #endregion Board Helpers

  // #endregion

  // #region UI & Events
  initUIEvents() {
    this.gameUI.startButton?.addEventListener('click', this.startButtonHandler);
    document.addEventListener('keydown', this.keyDownHandler);
  }

  keyDownHandler = (e) => {
    const { playing, win } = Game.STATUSES;

    if (this.status !== playing && this.status !== win) {
      return;
    }

    if (!Object.values(Game.DIRECTIONS).includes(e.key)) {
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    e.preventDefault();

    const { left, right, up, down } = Game.DIRECTIONS;

    switch (e.key) {
      case left:
        this.moveLeft();
        break;
      case right:
        this.moveRight();
        break;
      case up:
        this.moveUp();
        break;
      case down:
        this.moveDown();
        break;
    }
  };

  showRestartButton() {
    const startButton = this.gameUI.startButton;

    if (!startButton) {
      return;
    }

    startButton.textContent = 'Restart';
    startButton.classList.remove('start');
    startButton.classList.add('restart');
  }

  startButtonHandler = (e) => {
    if (this.status === Game.STATUSES.idle) {
      this.start();
    } else {
      this.restart();
    }
  };

  hideMessages() {
    ['messageLose', 'messageWin', 'messageStart'].forEach((field) => {
      this.gameUI[field]?.classList.add('hidden');
    });
  }

  setGameStatus(newStatus) {
    const { win, lose } = Game.STATUSES;

    if (newStatus !== win && newStatus !== lose) {
      return;
    }

    this.status = newStatus;

    if (newStatus === lose) {
      this.gameUI.messageLose?.classList.remove('hidden');
    }

    if (newStatus === win) {
      this.gameUI.messageWin?.classList.remove('hidden');
    }
  }

  render() {
    const { gameUI, score, size } = this;

    if (!gameUI.gameField) {
      return;
    }

    gameUI.gameScore.textContent = score;

    for (let rowIndex = 0; rowIndex < size; rowIndex++) {
      for (let colIndex = 0; colIndex < size; colIndex++) {
        const tableCell =
          gameUI.gameField.children[rowIndex].children[colIndex];

        this.renderCell(tableCell, rowIndex, colIndex);
      }
    }
  }

  renderCell(tableCell, row, col) {
    const block = this.board[row][col];
    const { renderedBlocks } = this;

    if (!block) {
      return;
    }

    let cell = renderedBlocks.get(block.id);

    if (!cell) {
      cell = this.createCell(block, tableCell);
    } else {
      this.placeCell(cell, tableCell);
      this.deleteMergedCell(block);
    }

    this.setCellClasses(cell, block.value, row, col);
    cell.textContent = block.value;
  }

  setCellClasses(blockElement, value, row, col) {
    const { newBlocksKeys, mergedBlocksKeys } = this;
    const cellKey = Game.coordKey(row, col);
    const classes = ['field-cell-overlay'];

    classes.push(`field-cell-overlay--${value}`);

    if (newBlocksKeys.includes(cellKey)) {
      classes.push('field-cell-overlay--new');
    }

    if (mergedBlocksKeys.includes(cellKey)) {
      classes.push('field-cell-overlay--join');
    }

    blockElement.className = classes.join(' ');
  }

  deleteMergedCell(block) {
    if (!block.mergedBlock) {
      return;
    }

    const { renderedBlocks } = this;

    const mergedBlock = renderedBlocks.get(block.mergedBlock.id);

    renderedBlocks.delete(block.mergedBlock);
    mergedBlock.remove();
    block.clearMergedBlock();
  }

  createCell(block, cellElement) {
    const cell = document.createElement('div');

    this.gameUI.gameWrapper.append(cell);
    this.placeCell(cell, cellElement, { animate: false });
    this.renderedBlocks.set(block.id, cell);

    return cell;
  }

  placeCell(blockElement, cellElement, { animate = true } = {}) {
    const { gameWrapper } = this.gameUI;

    if (!gameWrapper) {
      return;
    }

    const wrapperRect = gameWrapper.getBoundingClientRect();
    const cellRect = cellElement.getBoundingClientRect();
    const blockLeft = cellRect.left - wrapperRect.left;
    const blockTop = cellRect.top - wrapperRect.top;

    if (!animate) {
      blockElement.style.transition = 'none';
    }

    blockElement.style.transform = `translate3d(${blockLeft}px, ${blockTop}px, 0)`;
    blockElement.style.width = `${cellRect.width}px`;
    blockElement.style.height = `${cellRect.height}px`;

    if (!animate) {
      blockElement.getBoundingClientRect(); // reflow, чтобы мгновенный сдвиг применился до возврата transition
      blockElement.style.transition = '';
    }
  }

  deleteCells() {
    this.renderedBlocks.forEach((blockElement) => blockElement.remove());
  }

  // #endregion
}

class Block {
  static #maxId = 0;
  #id;
  #value = 0;
  #mergedBlock = null;

  constructor(value) {
    this.#value = value;
    this.#id = Block.#maxId;
    Block.#maxId++;
  }

  get id() {
    return this.#id;
  }

  get value() {
    return this.#value;
  }

  get mergedBlock() {
    return this.#mergedBlock;
  }

  canMarge(block) {
    return this.#value === block.value;
  }

  merge(block) {
    this.#value *= 2;
    this.#mergedBlock = block;
  }

  clearMergedBlock() {
    this.#mergedBlock = null;
  }
}

module.exports = Game;
