import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthProvider';
import { db } from '../../utils/firebase';
import { getUsersByIds } from '../../services/users';
import { isActiveTransaction } from '../../lib/legacyTransactions';

export const DataContext = createContext();
export const DataProvider = ({ children }) => {
    const { user } = useContext(AuthContext);
    const [groups, setGroups] = useState([]);
    const [groupsLoading, setGroupsLoading] = useState(true);
    const [transactions, setTransactions] = useState([]);
    const [transactionsLoading, setTransactionsLoading] = useState(true);
    const [users, setUsers] = useState({});
    const [requestGroups, setRequestGroups] = useState(true);
    const [requestTransactions, setRequestTransactions] = useState(true);
    const [requestUsers, setRequestUsers] = useState(true);

    useEffect(() => {
        let active = true;
        const temp = [];
        db.collection("transactions")
            .where("involved", "array-contains", user.uid)
            .get()
            .then((querySnapshot) => {
                querySnapshot.forEach((doc) => {
                    const finalTransaction = { id: doc.id, data: doc.data() };
                    // Removed transactions are kept in Firestore but hidden here.
                    if (isActiveTransaction(finalTransaction)) temp.push(finalTransaction);
                })
            })
            .catch((error) => {
                console.log("Error getting documents: ", error);
            })
            .finally(() => {
                if (active) {
                    setTransactions(temp);
                    setTransactionsLoading(false);
                }
            });
        return () => { active = false; };
    }, [user, requestTransactions]);

    useEffect(() => {
        let active = true;
        const temp = [];
        db.collection("groups")
            .where("members", "array-contains", user.uid)
            .get()
            .then((data) => {
                data.forEach((doc) => {
                    temp.push({ id: doc.id, data: doc.data() });
                });
            })
            .catch((error) => {
                console.log("Error getting documents: ", error);
            })
            .finally(() => {
                if (active) {
                    setGroups(temp)
                    setGroupsLoading(false)
                }
            });
        return () => { active = false; };
    }, [user, requestGroups]);

    // Everyone in your groups, plus anyone on your transactions.
    const friendIds = useMemo(() => {
        const ids = new Set([user.uid]);
        groups.forEach((group) => (group.data.members || []).forEach((id) => ids.add(id)));
        transactions.forEach((tx) => {
            (tx.data.involved || []).forEach((id) => ids.add(id));
            if (tx.data.paidBy) ids.add(tx.data.paidBy);
        });
        return Array.from(ids).sort();
    }, [user, groups, transactions]);
    const friendKey = friendIds.join(",");

    useEffect(() => {
        let active = true;
        // Batched lookups, so groups with more than 10 people still load every name.
        getUsersByIds(friendKey ? friendKey.split(",") : [])
            .then((found) => {
                if (active) setUsers(found);
            })
            .catch((error) => {
                console.log("Error getting documents: ", error);
            });
        return () => { active = false; };
    }, [friendKey, requestUsers]);

    return (
        <DataContext.Provider value={{
            groups,
            groupsLoading,
            setGroups,
            requestGroups,
            setRequestGroups,
            transactions,
            transactionsLoading,
            setTransactions,
            requestTransactions,
            setRequestTransactions,
            users,
            setUsers,
            requestUsers,
            setRequestUsers,
        }} >
            {children}
        </DataContext.Provider>
    )
}

export default DataProvider
