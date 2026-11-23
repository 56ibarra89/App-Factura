import { apiClient } from "../../../shared/api";
import type {
  CashExpense,
  CreateCashExpenseDto,
  ListCashExpensesQuery,
} from "../model/cash-expense.types";

export interface CashExpenseGateway {
  createExpense(data: CreateCashExpenseDto): Promise<CashExpense>;
  listExpenses(params?: ListCashExpensesQuery): Promise<CashExpense[]>;
  listExpensesByShift(shiftId: string): Promise<CashExpense[]>;
  getExpenseById(id: string): Promise<CashExpense>;
}

export const cashExpenseGateway: CashExpenseGateway = {
  createExpense: async (data: CreateCashExpenseDto): Promise<CashExpense> => {
    return apiClient("/cash-expenses", {
      method: "POST",
      body: JSON.stringify(data),
      validateResponse: (value) => {
        const expense = value as Partial<CashExpense> | null;
        if (
          !expense ||
          typeof expense.id !== "string" ||
          (data.id && expense.id !== data.id.toLowerCase()) ||
          typeof expense.shiftId !== "string" ||
          typeof expense.amount !== "number" ||
          !Number.isFinite(expense.amount)
        ) {
          throw new Error("No se pudo confirmar el registro del egreso. Intenta nuevamente.");
        }
        return expense as CashExpense;
      },
    });
  },

  listExpenses: async (params?: ListCashExpensesQuery): Promise<CashExpense[]> => {
    const query = new URLSearchParams();
    if (params?.shiftId) query.set("shiftId", params.shiftId);
    if (params?.cashierId) query.set("cashierId", params.cashierId);
    if (params?.category) query.set("category", params.category);
    if (params?.startDate) query.set("startDate", params.startDate);
    if (params?.endDate) query.set("endDate", params.endDate);

    const queryString = query.toString();
    const endpoint = queryString ? `/cash-expenses?${queryString}` : "/cash-expenses";
    return apiClient(endpoint);
  },

  listExpensesByShift: async (shiftId: string): Promise<CashExpense[]> => {
    return apiClient(`/cash-expenses/shift/${shiftId}`);
  },

  getExpenseById: async (id: string): Promise<CashExpense> => {
    return apiClient(`/cash-expenses/${id}`);
  },
};
