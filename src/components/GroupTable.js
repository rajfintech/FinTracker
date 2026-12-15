import Table from 'react-bootstrap/Table';
import { db } from '../utils/firebase';
import { useContext, useEffect, useState } from 'react';
import { AuthContext } from './Authentication/AuthProvider';
import { DataContext } from './Authentication/DataProvider';
import { Badge, Box, useToast } from '@chakra-ui/react';
import TransactionActions, { settleStatusLabel } from './TransactionActions';
import { isActiveTransaction } from '../lib/legacyTransactions';
import { formatINR, toPaise } from '../lib/money';
import { nameOf } from '../services/users';

const formatAmount = (amount) => {
    try {
        return formatINR(toPaise(amount));
    } catch (e) {
        return amount;
    }
}

function GroupTable({ request, setRequest, id }) {
    const { user } = useContext(AuthContext);
    const { users } = useContext(DataContext)
    const [transactions, setTransactions] = useState([]);
    const toast = useToast();

    useEffect(() => {
        let temp = [];
        db.collection("transactions")
            .where("involved", "array-contains", user.uid)
            .where("groupId", "==", id)
            .get()
            .then((querySnapshot) => {
                querySnapshot.forEach((doc) => {
                    const transaction = { id: doc.id, data: doc.data() };
                    // Removed transactions are kept in Firestore but hidden here.
                    if (isActiveTransaction(transaction)) temp.push(transaction);
                });
            })
            .catch((error) => {
                console.log("Error getting documents: ", error);
            })
            .finally(() => {
                setTransactions(temp)
            });
    }, [user, id, request]);

    const showMessage = (text, severity) => {
        toast({
            position: 'top-right',
            isClosable: true,
            render: () => (
                <Box color='white' p={3} bg={severity === 'error' ? 'red.500' : 'green.500'}>
                    {text}
                </Box>
            ),
        })
    }
    const getDate = (isoString) => {
        const date = new Date(isoString).toDateString()
        return date
    }

    return (





        <Table className="table align-middle mb-0 bg-white">


            <thead className="bg-light" >
                <tr>
                    <th>Name</th>
                    <th>Category</th>
                    <th>Day</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Amount</th>
                    <th>Actions</th>

                </tr>
            </thead>
            <tbody>

                {transactions?.map((transaction) => (
                    <tr key={transaction.id}>
                        <td><div className="d-flex align-items-center">



                            <div className="ms-3">
                                <p className="fw-bold mb-1">{transaction.data.title}</p>
                                <p className="text-muted mb-0">
                                    {transaction.data.paidBy === user.uid ? "YOU Paid" : `Paid by: ${nameOf(users, transaction.data.paidBy)}`}
                                </p>
                            </div>


                        </div></td>
                        <td><p className="fw-bold mb-1">{transaction.data.category}</p>
                            <p className="text-muted mb-0">{transaction.data.desc}</p>
                        </td>
                        <td>{transaction.data.day}</td>
                        <td>{getDate(transaction.data.datetime)}</td>
                        <td>

                            {transaction.data.status === 'settled' ? (
                                <div>
                                    <Badge variant='solid' colorScheme='green'>
                                        {settleStatusLabel(transaction.data)}
                                    </Badge>
                                </div>

                            ) : (
                                <div>
                                    <Badge variant='outline' colorScheme='red'>
                                        {settleStatusLabel(transaction.data)}
                                    </Badge>
                                </div>
                            )}

                        </td>

                        <td>{formatAmount(transaction.data.amount)}</td>

                        <td>
                            <TransactionActions
                                transaction={transaction}
                                users={users}
                                onChanged={() => setRequest(!request)}
                                onMessage={showMessage}
                            />
                        </td>
                    </tr>
                ))}
            </tbody>
        </Table>
    );
}

export default GroupTable;