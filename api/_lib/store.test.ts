import { MemoryBoardStore } from './store';
import { runBoardStoreContract } from './store.contract';

runBoardStoreContract(() => new MemoryBoardStore());
