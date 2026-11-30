// Public entry point of the savings feature. Other modules get the module and the read-only goal list
// query (ai-insights context, #47); nothing that writes.
export { SavingsModule } from './savings.module';
export { ListSavingsGoalsQuery } from './application/list-savings-goals.query';
