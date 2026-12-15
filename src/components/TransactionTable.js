import Table from 'react-bootstrap/Table';
// import Badge from 'react-bootstrap/Badge';
// import data from '../assets/TransactionData';
// import { db } from '../utils/firebase';
import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from './Authentication/AuthProvider';
import { DataContext } from './Authentication/DataProvider';
import { Avatar, AvatarGroup, Badge, Box, useToast } from '@chakra-ui/react';
import TransactionActions, { settleStatusLabel } from './TransactionActions';
import { formatINR, toPaise } from '../lib/money';
import { nameOf } from '../services/users';
// import RazorpayButton from './RazorpayButton';
// import Loader from './Loader';
// import getUserById from '../assets/queries';


const formatAmount = (amount) => {
    try {
        return formatINR(toPaise(amount));
    } catch (e) {
        return amount;
    }
}

function TransactionTable(props) {
    const { id, group } = props;
    const { user } = useContext(AuthContext);
    const { transactions, users, requestTransactions, setRequestTransactions } = useContext(DataContext)
    // const [request, setRequest] = useState(true);
    const [transactionData, setTransactionData] = useState([]);
    const toast = useToast();
    // const [loading, setLoading] = useState(true);
    // const [users, setUsers] = useState([]);


    useEffect(() => {
        // let temp = [];
        const arr = [];
            transactions.forEach(transaction => {
                if (id && group) {
                    if (transaction.data.involved.includes(id) && transaction.data.groupId === group) {
                        const temp = transaction;
                        // temp.data.paidBy = users[temp.data.paidBy]
                        arr.push(temp);
                    }
                }
                else if (group) {
                    if (transaction.data.groupId === group) {
                        const temp = transaction;
                        // temp.data.paidBy = users[temp.data.paidBy]
                        arr.push(temp);
                    }
                }
                else if (id) {
                    if (transaction.data.involved.includes(id)) {
                        const temp = transaction;
                        // temp.data.paidBy = users[temp.data.paidBy]
                        arr.push(temp);
                    }
                }
                else {
                    const temp = transaction;
                    // temp.data.paidBy = users[temp.data.paidBy]
                    arr.push(temp);
                }
            });
            setTransactionData(arr);
            // setLoading(false)


        // const getUserById=(id)=>{
        //         db.collection("users")
        //         .where("userId", "==", id)
        //         .get()
        //         .then((querySnapshot) => {
        //             querySnapshot.forEach((doc) => {
        //                 // doc.data() is never undefined for query doc snapshots
        //                 console.log(doc.id, " => ", doc.data());
        //                 temp.push(doc.data());
        //             });
        //         })
        //         .catch((error) => {
        //             console.log("Error getting documents: ", error);
        //         })
        //         .finally(() => setTransactions(temp))
        //     }
    }, [user, users, transactions, id, group]);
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
            <tbody style={{ overflowY: 'scroll' }}>

                {Object.keys(users).length !== 0 && transactionData?.map((transaction) => (
                    <tr key={transaction.id}>
                        <td><div className="d-flex align-items-center">



                            <div className="ms-3">
                                <p className="fw-bold mb-1">{transaction.data.groupTitle}</p>
                                <p className="text-muted mb-0">
                                    {transaction.data.paidBy === user.uid ? "YOU Paid" : `Paid by: ${nameOf(users, transaction.data.paidBy)}`}
                                    {/* {transaction.data.paidBy && (transaction.data.paidBy.userId === user.uid) ? "YOU Paid" : `Paid by: ${transaction.data.paidBy && transaction.data.paidBy.name}`} */}
                                </p>
                            </div>


                        </div></td>
                        <td>
                            <p className="fw-bold mb-1">{transaction.data.title}</p>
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

                        <td style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', alignContent: 'center', justifyContent: 'center' }}>

                            <p>{formatAmount(transaction.data.amount)}</p>
                            <div>
                                <AvatarGroup size='sm' max={5}>
                                    {transaction.data.involved.map((member, key) => (
                                        <Avatar key={key} name={nameOf(users, member)} src='' />
                                    ))}
                                </AvatarGroup>
                            </div>

                        </td>

                        <td>
                            <TransactionActions
                                transaction={transaction}
                                users={users}
                                onChanged={() => setRequestTransactions(!requestTransactions)}
                                onMessage={showMessage}
                            />
                        </td>
                    </tr>
                )
                )
                }
            </tbody>
        </Table>
    );
}

export default TransactionTable;