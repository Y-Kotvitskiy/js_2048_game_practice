/* eslint-disable no-new-wrappers */
'use strict';

const Block = require('./Block.class');

/**
 * This class represents the game.
 * Now it has a basic structure, that is needed for testing.
 * Feel free to add more props and methods if needed.
 */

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

  newBlockIds = new Set();
  mergedBlockIds = [];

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
    this.newBlockIds.clear();
    this.mergedBlockIds = [];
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

    this.mergedBlockIds = [];

    this.slideBoard(direction);

    if (JSON.stringify(this.getState()) === prevState) {
      return;
    }

    this.newBlockIds.clear();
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
    const { board: state, mergedBlockIds, slideBlocksLeft } = this;

    for (let rowIndex = 0; rowIndex < this.size; rowIndex++) {
      const coords = Array.from({ length: this.size }, (_, colIndex) =>
        this.getCoordAt(direction, rowIndex, colIndex),
      );
      const { newRow, rowMergedBlockIds, scoreGain, maxMergedValue } =
        slideBlocksLeft(coords.map(([row, col]) => this.board[row][col]));

      if (maxMergedValue === this.winValue) {
        this.setGameStatus(Game.STATUSES.win);
      }

      this.score += scoreGain;

      newRow.forEach((value, colIndex) => {
        const [row, col] = coords[colIndex];

        state[row][col] = value;
      });

      rowMergedBlockIds.forEach(([colIndex, mergedBlock]) => {
        const [row, col] = coords[colIndex];

        (mergedBlockIds[row] ??= [])[col] = mergedBlock;
      });
    }
  }

  slideBlocksLeft(row) {
    const size = row.length;
    const rowMergedBlockIds = [];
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
        rowMergedBlockIds.push([i, currentBlock]);
      }
    }

    newRow = newRow.concat(Array(size - newRow.length).fill(null));

    return {
      newRow,
      rowMergedBlockIds,
      scoreGain,
      maxMergedValue,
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
    const { board, newBlockIds } = this;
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
    newBlockIds.add(board[zeroRow][zeroCol].id);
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
    return numberBoard.map((row) =>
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
    const { gameUI, board, score } = this;

    if (!gameUI.gameField) {
      return;
    }

    gameUI.gameScore.textContent = score;

    board.forEach((row, rowIndex) =>
      row.forEach((block, colIndex) => {
        if (block) {
          const slotElement = gameUI.gameField.rows[rowIndex].cells[colIndex];

          this.renderCell(slotElement, rowIndex, colIndex);
        }
      }),
    );
  }

  renderCell(slotElement, row, col) {
    const block = this.board[row][col];
    const { renderedBlocks } = this;

    if (!block) {
      return;
    }

    let blockElement = renderedBlocks.get(block.id);

    if (!blockElement) {
      blockElement = this.createCell(block, slotElement);
    } else {
      this.placeCell(blockElement, slotElement);
      this.deleteMergedCell(row, col);
    }

    this.setCellClasses(blockElement, block, row, col);
    blockElement.textContent = block.value;
  }

  setCellClasses(blockElement, { id, value }, row, col) {
    const { newBlockIds, mergedBlockIds } = this;
    const classes = ['field-cell-overlay'];

    classes.push(`field-cell-overlay--${value}`);

    if (newBlockIds.has(id)) {
      classes.push('field-cell-overlay--new');
    }

    if (mergedBlockIds[row]?.[col]) {
      classes.push('field-cell-overlay--join');
    }

    blockElement.className = classes.join(' ');
  }

  deleteMergedCell(row, col) {
    const mergedBlock = this.mergedBlockIds[row]?.[col];

    if (!mergedBlock) {
      return;
    }

    const { renderedBlocks } = this;
    const mergedBlockId = mergedBlock.id;

    const mergedBlockElement = renderedBlocks.get(mergedBlockId);

    renderedBlocks.delete(mergedBlockId);
    mergedBlockElement.remove();
  }

  createCell(block, cellElement) {
    const { gameWrapper } = this.gameUI;

    if (!gameWrapper) {
      return;
    }

    const blockElement = document.createElement('div');

    gameWrapper.append(blockElement);
    this.placeCell(blockElement, cellElement, { animate: false });
    this.renderedBlocks.set(block.id, blockElement);

    return blockElement;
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
      blockElement.getBoundingClientRect();
      blockElement.style.transition = '';
    }
  }

  deleteCells() {
    const { renderedBlocks } = this;

    renderedBlocks.forEach((blockElement) => blockElement.remove());
    renderedBlocks.clear();
  }

  // #endregion
}

module.exports = Game;
